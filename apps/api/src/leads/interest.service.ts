import { Injectable } from '@nestjs/common';
import { Prisma, type TenantContext } from '@vertex/db';
import { PrismaService } from '../prisma/prisma.service';
import { INTEREST_DAYS, interestOf, REACHES, type Interest, type Trace } from './interest';
import { leadsVisibleTo } from './lead-visibility';

interface Row {
  visitorId: string;
  week: number;
  visits: number;
  saves: number;
  reaches: number;
  clicks: number;
  type: string;
  action: string | null;
  at: Date;
}

/** How interested each lead looks, worked out from their visits as it is asked for (see interest.ts). */
@Injectable()
export class InterestService {
  constructor(private readonly prisma: PrismaService) {}

  private get db() {
    return this.prisma.client;
  }

  /** By lead, for every lead the person may see, or one of them. */
  async list(viewer: TenantContext, orgId: string, id?: string): Promise<({ id: string } & Interest)[]> {
    const leads = await this.db.lead.findMany({
      where: { ...leadsVisibleTo(viewer), ...(id ? { id } : {}) },
      select: { id: true, source: true, temperature: true, createdAt: true, visitorId: true },
    });
    const visitors = [...new Set(leads.flatMap((l) => (l.visitorId ? [l.visitorId] : [])))];
    const traces = await this.traces(orgId, id ? visitors : null, visitors.length);
    return leads.map((l) => ({ id: l.id, ...interestOf(l, (l.visitorId && traces.get(l.visitorId)) || null) }));
  }

  /** Raw, so the workspace is named here: this query is not scoped by itself. */
  private async traces(orgId: string, only: string[] | null, any: number): Promise<Map<string, Trace>> {
    if (!any) return new Map();
    const now = Date.now();
    const from = new Date(now - INTEREST_DAYS * 86_400_000);
    const week = new Date(now - 7 * 86_400_000);
    const rows = await this.db.$queryRaw<Row[]>(Prisma.sql`
      SELECT "visitorId",
        -- A tap and the view it opens, and what follows with no half hour of quiet between, are one visit.
        count(*) FILTER (WHERE arrived AND "createdAt" >= ${week})::int AS week,
        count(*) FILTER (WHERE arrived)::int AS visits,
        count(*) FILTER (WHERE type = 'SAVE')::int AS saves,
        count(DISTINCT coalesce(metadata->>'type', metadata->>'kind')) FILTER (WHERE type = 'CLICK' AND (metadata->>'type' IN (${Prisma.join([...REACHES])}) OR metadata->>'kind' = 'payment'))::int AS reaches,
        count(*) FILTER (WHERE type = 'CLICK' AND NOT (coalesce(metadata->>'type', '') IN (${Prisma.join([...REACHES])}) OR coalesce(metadata->>'kind', '') = 'payment'))::int AS clicks,
        (array_agg(type::text ORDER BY "createdAt" DESC))[1] AS type,
        (array_agg(coalesce(metadata->>'type', metadata->>'kind') ORDER BY "createdAt" DESC))[1] AS action,
        max("createdAt") AS at
      FROM (
        SELECT *, coalesce("createdAt" - lag("createdAt") OVER (PARTITION BY "visitorId" ORDER BY "createdAt") > interval '30 minutes', true) AS arrived
        FROM events
        WHERE "orgId" = ${orgId} AND "createdAt" >= ${from}
          AND ${only ? Prisma.sql`"visitorId" IN (${Prisma.join(only)})` : Prisma.sql`"visitorId" IN (SELECT "visitorId" FROM leads WHERE "orgId" = ${orgId} AND "deletedAt" IS NULL)`}
      ) e
      GROUP BY "visitorId"
    `);
    return new Map(rows.map((r) => [r.visitorId, { week: r.week, visits: r.visits, saves: r.saves, reaches: r.reaches, clicks: r.clicks, last: { type: r.type, action: r.action, at: r.at } }]));
  }
}
