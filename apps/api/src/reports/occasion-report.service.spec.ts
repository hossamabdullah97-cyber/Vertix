import { NotFoundException } from '@nestjs/common';
import { OccasionReportService } from './occasion-report.service';

const ov = (leads: number, taps: number, uv: number, views = 0) => ({ people: { NFC_SCAN: taps, VIEW: views }, uniqueVisitors: uv, leads });
const day = (d: string, taps: number, views: number, leads: number, reached: number) => ({ day: d, people: { NFC_SCAN: taps, VIEW: views }, LEADS: leads, reached });

function setup(occasion: unknown, raw: unknown[][] = [], days: unknown[] = []) {
  const queue = [...raw];
  const db = {
    occasion: { findFirst: jest.fn().mockResolvedValue(occasion) },
    // hourRows, meetings, reply, won, in that order
    $queryRaw: jest.fn(async () => queue.shift() ?? []),
    lead: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const analytics = {
    overview: jest.fn().mockResolvedValueOnce(ov(12, 40, 90, 200)),
    // The four weeks before, then the days of the occasion.
    timeseries: jest.fn().mockResolvedValueOnce([day('2026-10-20', 50, 0, 20, 100), day('2026-11-02', 6, 0, 8, 40)]).mockResolvedValueOnce(days),
    memberPerformance: jest.fn().mockResolvedValue([{ user: { id: 'u', name: 'Omar', email: 'o@x' }, leads: 12, scans: 40, visitors: 90, wonLeads: 1 }, { user: { id: 'v', name: 'Idle', email: 'i@x' }, leads: 0, scans: 0, visitors: 0, wonLeads: 0 }]),
    tagPerformance: jest.fn().mockResolvedValue([]),
  };
  const service = new OccasionReportService({ client: db } as never, analytics as never, { get: () => 'Africa/Cairo' } as never);
  return { service, db, analytics };
}

const tenant = { orgId: 'o1', userId: 'u1', role: 'OWNER' } as never;
const expo = { id: 'e1', name: 'Cairo ICT', startsOn: new Date('2026-11-15T00:00:00Z'), endsOn: new Date('2026-11-17T00:00:00Z') };

describe('OccasionReportService', () => {
  it('counts a running occasion up to now, every day of it, against the four weeks before', async () => {
    const now = new Date('2026-11-16T15:00:00Z');
    const { service, analytics } = setup(expo, [[{ hour: 14, n: 25 }], [{ n: 3 }], [{ contacted: 8, median: 2.25 }], [{ n: 1, value: 50000 }]], [day('2026-11-15', 30, 150, 9, 120)]);
    const r = await service.report(tenant, 'e1', now);
    expect(r.occasion).toMatchObject({ status: 'live', day: 2, days: 3, startsOn: '2026-11-15', endsOn: '2026-11-17' });
    // Midnight in Cairo, not in London; four weeks before it, over a change of clocks.
    const from = new Date('2026-11-14T22:00:00Z');
    expect(analytics.overview).toHaveBeenCalledWith('o1', from, now);
    expect(analytics.timeseries).toHaveBeenNthCalledWith(1, 'o1', new Date('2026-10-17T21:00:00Z'), from, undefined, 'Africa/Cairo');
    expect(r.days).toEqual([{ date: '2026-11-15', taps: 30, views: 150, leads: 9 }, { date: '2026-11-16', taps: 0, views: 0, leads: 0 }, { date: '2026-11-17', taps: 0, views: 0, leads: 0 }]);
    expect(r.hours[14]).toBe(25);
    expect(r.usual).toEqual({ leads: 1, taps: 2, reached: 5 });
    expect(r.totals).toMatchObject({ leads: 12, taps: 40, reached: 90, meetings: 3, contacted: 8, medianReplyHours: 2.3, won: { count: 1, value: 50000 } });
    // Members with nothing to show are left out.
    expect(r.members.map((m) => m.user.name)).toEqual(['Omar']);
  });

  it('knows an occasion that has not started or is over', async () => {
    const before = await setup(expo).service.report(tenant, 'e1', new Date('2026-11-01T10:00:00Z'));
    expect(before.occasion).toMatchObject({ status: 'upcoming', day: null });
    const after = await setup(expo).service.report(tenant, 'e1', new Date('2026-12-01T10:00:00Z'));
    expect(after.occasion).toMatchObject({ status: 'past', day: null });
  });

  it('refuses an occasion of another workspace', async () => {
    await expect(setup(null).service.report(tenant, 'nope')).rejects.toBeInstanceOf(NotFoundException);
  });
});
