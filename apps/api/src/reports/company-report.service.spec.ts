import { NotFoundException } from '@nestjs/common';
import { CompanyReportService } from './company-report.service';

const tenant = { orgId: 'o1', userId: 'boss', role: 'OWNER' } as never;

function setup({ kind = 'TEAM', rows = [] as { whose: string | null; n: number }[], active = [] as string[], hits = 1 } = {}) {
  const db = {
    organization: { findUnique: jest.fn().mockResolvedValue({ kind }) },
    pipelineStage: { findMany: jest.fn().mockResolvedValue([{ id: 'new' }, { id: 'won', isWon: true }]) },
    membership: { findMany: jest.fn().mockResolvedValue(active.map((userId) => ({ userId }))) },
    user: { findMany: jest.fn().mockResolvedValue([]) },
    $queryRaw: jest.fn().mockResolvedValue(rows),
  };
  const notifications = { notify: jest.fn().mockResolvedValue(undefined) };
  const throttle = { hit: jest.fn().mockResolvedValue(hits) };
  const service = new CompanyReportService({ client: db } as never, { get: () => 'Africa/Cairo' } as never, notifications as never, throttle as never);
  return { service, db, notifications, throttle };
}

describe('CompanyReportService', () => {
  it('is for a team, not for one person on their own', async () => {
    const { service } = setup({ kind: 'PERSONAL' });
    await expect(service.report(tenant, 30)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.list(tenant, 'waiting')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remind(tenant)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('knows its lists by name', async () => {
    await expect(setup().service.list(tenant, 'everyone')).rejects.toBeInstanceOf(NotFoundException);
    await expect(setup().service.list(tenant, 'waiting')).resolves.toEqual({ total: 0, items: [] });
  });

  it('reminds each person once with how many they have, but not whoever asks nor who has left', async () => {
    const { service, notifications } = setup({ rows: [{ whose: 'ahmed', n: 4 }, { whose: 'boss', n: 1 }, { whose: 'gone', n: 2 }, { whose: null, n: 3 }], active: ['ahmed', 'boss'] });
    await expect(service.remind(tenant)).resolves.toEqual({ people: 1, again: false, unassigned: 5 });
    expect(notifications.notify).toHaveBeenCalledTimes(1);
    expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ userId: 'ahmed', orgId: 'o1', type: 'leads.waiting', metadata: { count: 4 } }));
  });

  it('does not remind twice in half a day, nor use up the turn when there is nobody', async () => {
    const twice = setup({ rows: [{ whose: 'ahmed', n: 4 }], active: ['ahmed'], hits: 2 });
    await expect(twice.service.remind(tenant)).resolves.toEqual({ people: 1, again: true, unassigned: 0 });
    expect(twice.notifications.notify).not.toHaveBeenCalled();
    const nobody = setup();
    await expect(nobody.service.remind(tenant)).resolves.toEqual({ people: 0, again: false, unassigned: 0 });
    expect(nobody.throttle.hit).not.toHaveBeenCalled();
  });
});
