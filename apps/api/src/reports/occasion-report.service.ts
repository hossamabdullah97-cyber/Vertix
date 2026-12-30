import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, type TenantContext } from '@vertex/db';
import { PrismaService } from '../prisma/prisma.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { COUNTED, PERSON } from '../analytics/counting';
import { localMidnight } from '../common/zone';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** The "usual day" an event is compared with: the four weeks before it. */
const BASELINE_DAYS = 28;

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export interface OccasionReport {
  occasion: { id: string; name: string; startsOn: string; endsOn: string; days: number; status: 'upcoming' | 'live' | 'past'; day: number | null };
  totals: {
    taps: number;
    reached: number;
    views: number;
    leads: number;
    meetings: number;
    contacted: number;
    medianReplyHours: number | null;
    won: { count: number; value: number };
  };
  /** Per day over the four weeks before, for "3× your usual day". */
  usual: { leads: number; taps: number; reached: number };
  days: { date: string; taps: number; views: number; leads: number }[];
  /** People by hour of the day, in the workspace's time zone, all days together. */
  hours: number[];
  members: Awaited<ReturnType<AnalyticsService['memberPerformance']>>;
  chips: Awaited<ReturnType<AnalyticsService['tagPerformance']>>;
  leads: {
    id: string;
    name: string | null;
    company: string | null;
    email: string | null;
    phone: string | null;
    createdAt: Date;
    firstContactedAt: Date | null;
    stageId: string | null;
    value: number;
    by: string | null;
  }[];
}

/**
 * What an exhibition, a launch or any other occasion the workspace marked
 * brought in, the whole of it, measured against an ordinary day: the case a
 * company makes for its next stand. Days and hours are those of
 * DEFAULT_TIMEZONE, which is where the stand was. Taps, visits and reached
 * are people, each counted once.
 */
@Injectable()
export class OccasionReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly analytics: AnalyticsService,
    private readonly config: ConfigService,
  ) {}

  private get db() {
    return this.prisma.client;
  }

  async report(tenant: TenantContext, id: string, now = new Date()): Promise<OccasionReport> {
    const o = await this.db.occasion.findFirst({ where: { id }, select: { id: true, name: true, startsOn: true, endsOn: true } });
    if (!o) throw new NotFoundException('Occasion not found');
    const orgId = tenant.orgId;
    const zone = this.config.get<string>('DEFAULT_TIMEZONE') || 'Africa/Cairo';

    // Its days are days where it is held: from midnight there, not in London.
    const at = (key: string, plus = 0) => localMidnight(zone, Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)) + plus);
    const from = at(dayKey(o.startsOn));
    const end = at(dayKey(o.endsOn), 1);
    // A running occasion is measured up to now.
    const to = now < end ? now : end;
    const days = Math.round((end.getTime() - from.getTime()) / DAY);
    const status = now < from ? 'upcoming' : now >= end ? 'past' : 'live';
    const occasion = {
      id: o.id,
      name: o.name,
      startsOn: dayKey(o.startsOn),
      endsOn: dayKey(o.endsOn),
      days,
      status,
      day: status === 'live' ? Math.floor((now.getTime() - from.getTime() + HOUR) / DAY) + 1 : null,
    } as const;

    const baseFrom = at(dayKey(o.startsOn), -BASELINE_DAYS);
    const empty = status === 'upcoming';
    const window = empty ? { from, to: from } : { from, to };

    const [overview, baseline, members, chips, dayRows, hourRows, [meetings], [reply], [won], leads] = await Promise.all([
      this.analytics.overview(orgId, window.from, window.to),
      this.analytics.timeseries(orgId, baseFrom, from, undefined, zone),
      empty ? Promise.resolve([]) : this.analytics.memberPerformance(orgId, window.from, window.to),
      empty ? Promise.resolve([]) : this.analytics.tagPerformance(orgId, window.from, window.to, 5),
      this.analytics.timeseries(orgId, window.from, window.to, undefined, zone),
      // People at the stand by hour: a tap and the page it opens are one person.
      this.db.$queryRaw<{ hour: number; n: number }[]>(Prisma.sql`
        SELECT hour, sum(people)::int AS n FROM (
          SELECT extract(hour FROM (e."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${zone})::int AS hour, date_trunc('day', (e."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${zone}) AS day, count(DISTINCT ${PERSON}) AS people
          FROM events e WHERE e."orgId" = ${orgId} AND e.type IN ('NFC_SCAN', 'VIEW') AND e."createdAt" >= ${window.from} AND e."createdAt" < ${window.to} AND ${COUNTED}
          GROUP BY 1, 2) h
        GROUP BY 1`),
      this.db.$queryRaw<{ n: number }[]>`
        SELECT count(*)::int AS n FROM lead_activities la JOIN leads l ON l.id = la."leadId"
        WHERE l."orgId" = ${orgId} AND l."deletedAt" IS NULL AND la.type = 'MEETING'
          AND NOT coalesce((la.metadata->>'manual')::boolean, false)
          AND la."createdAt" >= ${window.from} AND la."createdAt" < ${window.to}`,
      this.db.$queryRaw<{ contacted: number; median: number | null }[]>`
        SELECT count("firstContactedAt")::int AS contacted,
               percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM "firstContactedAt" - "createdAt") / 3600) AS median
        FROM leads WHERE "orgId" = ${orgId} AND "deletedAt" IS NULL AND "createdAt" >= ${window.from} AND "createdAt" < ${window.to}`,
      // The event's leads that have since been won, whenever that happened.
      this.db.$queryRaw<{ n: number; value: number }[]>`
        SELECT count(*)::int AS n, coalesce(sum(l.value), 0)::int AS value
        FROM leads l JOIN pipeline_stages s ON s.id = l."stageId" AND s."isWon"
        WHERE l."orgId" = ${orgId} AND l."deletedAt" IS NULL AND l."createdAt" >= ${window.from} AND l."createdAt" < ${window.to}`,
      this.db.lead.findMany({
        where: { createdAt: { gte: window.from, lt: window.to } },
        orderBy: { createdAt: 'desc' },
        take: 500,
        select: {
          id: true,
          name: true,
          company: true,
          email: true,
          phone: true,
          createdAt: true,
          firstContactedAt: true,
          stageId: true,
          value: true,
          assignee: { select: { name: true, email: true } },
          tag: { select: { assignedUser: { select: { name: true, email: true } } } },
          card: { select: { owner: { select: { name: true, email: true } } } },
        },
      }),
    ]);

    // Every day of the occasion, the quiet ones too.
    const byDay = new Map(dayRows.map((r) => [r.day, r]));
    const dayList: OccasionReport['days'] = Array.from({ length: days }, (_, i) => {
      const key = dayKey(new Date(Date.parse(`${dayKey(o.startsOn)}T00:00:00Z`) + i * DAY));
      const d = byDay.get(key);
      return { date: key, taps: d?.people.NFC_SCAN ?? 0, views: d?.people.VIEW ?? 0, leads: d?.LEADS ?? 0 };
    });
    const hours = Array.from({ length: 24 }, () => 0);
    for (const r of hourRows) hours[r.hour] = r.n;

    // An ordinary day: the people of each day, averaged over all of them, the quiet ones too.
    const usual = (of: (d: (typeof baseline)[number]) => number) => Math.round((baseline.reduce((n, d) => n + of(d), 0) / BASELINE_DAYS) * 10) / 10;

    const person = (u?: { name: string | null; email: string } | null) => (u ? u.name || u.email : null);

    return {
      occasion,
      totals: {
        taps: overview.people.NFC_SCAN,
        reached: overview.uniqueVisitors,
        views: overview.people.VIEW,
        leads: overview.leads,
        meetings: meetings?.n ?? 0,
        contacted: reply?.contacted ?? 0,
        medianReplyHours: reply?.median === null || reply?.median === undefined ? null : Math.round(Number(reply.median) * 10) / 10,
        won: { count: won?.n ?? 0, value: won?.value ?? 0 },
      },
      usual: {
        leads: usual((d) => d.LEADS),
        taps: usual((d) => d.people.NFC_SCAN),
        reached: usual((d) => d.reached),
      },
      days: dayList,
      hours,
      members: members.filter((m) => m.leads > 0 || m.scans > 0 || m.visitors > 0),
      chips,
      leads: leads.map((l) => ({
        id: l.id,
        name: l.name,
        company: l.company,
        email: l.email,
        phone: l.phone,
        createdAt: l.createdAt,
        firstContactedAt: l.firstContactedAt,
        stageId: l.stageId,
        value: l.value,
        // Whoever has it now (the assignee), else whoever brought it in: the chip's holder, else the card's owner.
        by: person(l.assignee) ?? person(l.tag?.assignedUser) ?? person(l.card?.owner),
      })),
    };
  }
}

