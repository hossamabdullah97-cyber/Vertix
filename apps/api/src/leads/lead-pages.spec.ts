import type { TenantContext } from '@vertex/db';
import { LeadPagesService, cursorOf, readCursor } from './lead-pages.service';

const as = (role: string) => ({ orgId: 'o1', userId: 'u1', role }) as TenantContext;
const own = { OR: [{ assignedTo: 'u1' }, { card: { ownerId: 'u1' } }] };
const at = (n: number) => new Date(Date.UTC(2026, 0, 1, 0, n));
const lead = (n: number) => ({ id: `l${n}`, createdAt: at(n) });

function setup(over: { leads?: unknown[]; activities?: unknown[] } = {}) {
  const db = {
    pipelineStage: { findFirst: jest.fn(async () => ({ id: 'new' })) },
    lead: {
      findMany: jest.fn(async (_: any) => over.leads ?? []),
      count: jest.fn(async (_: any) => 42),
      groupBy: jest.fn(async (_: any) => [] as unknown[]),
      findFirst: jest.fn(async (_: any) => null),
    },
    leadActivity: { findMany: jest.fn(async (_: any) => over.activities ?? []) },
  };
  return { db, service: new LeadPagesService({ client: db } as never) };
}

describe('a page of leads', () => {
  it('says where to carry on from, and counts once', async () => {
    const { service, db } = setup({ leads: [lead(5), lead(4), lead(3)] });
    const first = await service.page(as('OWNER'), { limit: 2 });
    expect(first.items.map((l) => l.id)).toEqual(['l5', 'l4']);
    expect(first.total).toBe(42);
    expect(readCursor(first.next!)).toEqual({ at: at(4), id: 'l4' });

    db.lead.findMany.mockResolvedValueOnce([lead(3)]);
    const second = await service.page(as('OWNER'), { limit: 2, cursor: first.next! });
    expect(second).toMatchObject({ next: null, total: null });
    expect(JSON.stringify(db.lead.findMany.mock.calls[1]![0].where)).toContain('"id":{"lt":"l4"}');
    expect(db.lead.count).toHaveBeenCalledTimes(1);
  });

  it('keeps a member to their own leads, in the list and the totals', async () => {
    const { service, db } = setup();
    await service.page(as('EMPLOYEE'), { limit: 30, q: 'mona' });
    expect(db.lead.findMany.mock.calls[0]![0].where.AND).toContainEqual(own);
    await service.summary(as('EMPLOYEE'));
    for (const [args] of db.lead.groupBy.mock.calls) expect(JSON.stringify(args.where)).toContain('"ownerId":"u1"');
    expect(db.leadActivity.findMany.mock.calls.at(-1)![0].where.lead.AND).toEqual([{ orgId: 'o1', deletedAt: null }, own]);
  });

  it('shows a lead in no stage in the first one', async () => {
    const { service, db } = setup();
    await service.page(as('OWNER'), { limit: 30, stage: 'new' });
    expect(db.lead.findMany.mock.calls[0]![0].where.AND).toContainEqual({ OR: [{ stageId: 'new' }, { stageId: null }] });
    await service.page(as('OWNER'), { limit: 30, stage: 'won' });
    expect(db.lead.findMany.mock.calls[1]![0].where.AND).toContainEqual({ stageId: 'won' });
  });

  it('carries what the lead asked for, not what the team wrote', async () => {
    const { service } = setup({
      leads: [lead(3), lead(2), lead(1)],
      activities: [
        { leadId: 'l3', metadata: { manual: true, note: 'Call after five' } },
        { leadId: 'l3', metadata: { intent: 'QUOTE', note: ' Two offices ' } },
        { leadId: 'l2', metadata: { intent: 'MEETING', note: null, meetingAt: '2026-02-01T10:00:00.000Z', timezone: 'Africa/Cairo' } },
        { leadId: 'l1', metadata: { intent: 'CONTACT', note: null } },
      ],
    });
    const { items } = await service.page(as('OWNER'), { limit: 30 });
    expect(items.map((l) => l.request)).toEqual([
      { note: 'Two offices', intent: 'QUOTE', meetingAt: null, timezone: null },
      { note: null, intent: 'MEETING', meetingAt: '2026-02-01T10:00:00.000Z', timezone: 'Africa/Cairo' },
      null,
    ]);
  });
});

describe('the totals', () => {
  it('fold leads in no stage into the first, and leave out declined meetings', async () => {
    const { service, db } = setup({
      activities: [
        { metadata: { meetingAt: '2030-01-02T10:00:00.000Z', status: 'ACCEPTED' }, lead: { id: 'b' } },
        { metadata: { meetingAt: '2030-01-01T10:00:00.000Z' }, lead: { id: 'a' } },
        { metadata: { meetingAt: '2030-01-01T09:00:00.000Z', status: 'DECLINED' }, lead: { id: 'x' } },
      ],
    });
    db.lead.groupBy.mockResolvedValueOnce([
      { stageId: null, _count: { _all: 2 }, _sum: { value: 10 } },
      { stageId: 'new', _count: { _all: 3 }, _sum: { value: null } },
      { stageId: 'won', _count: { _all: 1 }, _sum: { value: 5 } },
    ]);
    const s = await service.summary(as('OWNER'));
    expect(s.total).toBe(6);
    expect(s.byStage).toEqual({ new: { count: 5, value: 10 }, won: { count: 1, value: 5 } });
    expect(s.meetings.map((m) => (m.lead as { id: string }).id)).toEqual(['a', 'b']);
  });
});

it('reads only a cursor it wrote', () => {
  expect(readCursor(cursorOf(lead(1)))).toEqual({ at: at(1), id: 'l1' });
  for (const bad of ['', 'x', undefined, '12']) expect(readCursor(bad)).toBeNull();
});
