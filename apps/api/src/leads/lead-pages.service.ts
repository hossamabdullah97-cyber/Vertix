import { Injectable } from '@nestjs/common';
import type { Prisma, TenantContext } from '@vertex/db';
import type { LeadPageQuery } from '@vertex/shared';
import { PrismaService } from '../prisma/prisma.service';
import { leadsVisibleTo } from './lead-visibility';

const SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  company: true,
  score: true,
  value: true,
  temperature: true,
  source: true,
  metAt: true,
  photoUrl: true,
  stageId: true,
  lostReason: true,
  assignedTo: true,
  firstContactedAt: true,
  lastContactedAt: true,
  lastVisitAt: true,
  createdAt: true,
  customFields: true,
  card: { select: { slug: true } },
} as const;

/** What a lead asked for when they left their details: their own words, and the time they picked if any. */
export interface LeadRequest {
  note: string | null;
  intent: string | null;
  meetingAt: string | null;
  timezone: string | null;
}

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** A place in the list, newest first: the last lead shown. The id settles two that came in the same moment. */
export const cursorOf = (l: { id: string; createdAt: Date }) => `${l.createdAt.getTime()}_${l.id}`;
export function readCursor(raw: string | undefined): { at: Date; id: string } | null {
  const m = /^(\d{1,15})_(.+)$/.exec(raw ?? '');
  return m ? { at: new Date(Number(m[1])), id: m[2]! } : null;
}

/**
 * The leads a screen at a time, and the totals beside them, so a workspace
 * with thousands of leads opens as quickly as one with ten.
 */
@Injectable()
export class LeadPagesService {
  constructor(private readonly prisma: PrismaService) {}

  private get db() {
    return this.prisma.client;
  }

  /** The pipeline's first stage: where a lead waits until someone picks it up. */
  private async firstStage(): Promise<string | null> {
    return (await this.db.pipelineStage.findFirst({ orderBy: { order: 'asc' }, select: { id: true } }))?.id ?? null;
  }

  private waiting(first: string | null): Prisma.LeadWhereInput {
    return { firstContactedAt: null, OR: [{ stageId: null }, ...(first ? [{ stageId: first }] : [])] };
  }

  async page(viewer: TenantContext, q: LeadPageQuery) {
    const and: Prisma.LeadWhereInput[] = [leadsVisibleTo(viewer)];
    if (q.stage || q.waiting) {
      const first = await this.firstStage();
      if (q.waiting) and.push(this.waiting(first));
      // A lead in no stage shows in the first one, as on the board.
      if (q.stage) and.push(q.stage === first ? { OR: [{ stageId: q.stage }, { stageId: null }] } : { stageId: q.stage });
    }
    if (q.temperature) and.push({ temperature: q.temperature });
    if (q.source) and.push({ source: q.source });
    if (q.minValue) and.push({ value: { gte: q.minValue } });
    const find = q.q?.trim();
    if (find) {
      const has = { contains: find, mode: 'insensitive' as const };
      and.push({
        OR: [{ name: has }, { company: has }, { email: has }, { phone: { contains: find } }, { activities: { some: { metadata: { path: ['note'], string_contains: find } } } }],
      });
    }
    const where: Prisma.LeadWhereInput = { AND: and };
    const from = readCursor(q.cursor);
    const [rows, total] = await Promise.all([
      this.db.lead.findMany({
        where: from ? { AND: [...and, { OR: [{ createdAt: { lt: from.at } }, { createdAt: from.at, id: { lt: from.id } }] }] } : where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: q.limit + 1,
        select: SELECT,
      }),
      // Counted once, with the first page; the later ones carry on from it.
      from ? null : this.db.lead.count({ where }),
    ]);
    const items = rows.slice(0, q.limit);
    const asked = await this.requests(items.map((l) => l.id));
    return {
      items: items.map((l) => ({ ...l, request: asked.get(l.id) ?? null })),
      next: rows.length > q.limit ? cursorOf(items[items.length - 1]!) : null,
      total,
    };
  }

  /** The first thing each lead said, by lead. The ids were already found under the viewer's own rules. */
  private async requests(ids: string[]): Promise<Map<string, LeadRequest>> {
    const out = new Map<string, LeadRequest>();
    if (!ids.length) return out;
    const rows = await this.db.leadActivity.findMany({
      where: { leadId: { in: ids }, type: { in: ['NOTE', 'MEETING'] } },
      orderBy: { createdAt: 'asc' },
      select: { leadId: true, metadata: true },
    });
    for (const r of rows) {
      const m = (r.metadata ?? {}) as Record<string, unknown>;
      // Notes the team wrote are about the lead, not from them.
      if (m.manual || out.has(r.leadId)) continue;
      const request = { note: text(m.note), intent: text(m.intent), meetingAt: text(m.meetingAt), timezone: text(m.timezone) };
      if (request.note || request.meetingAt || (request.intent && request.intent !== 'CONTACT')) out.set(r.leadId, request);
    }
    return out;
  }

  /** The whole list in numbers: how many in each stage, from each place and card, waiting for an answer, and the next meetings. */
  /** `from` counts only the leads that came in since then. */
  async summary(viewer: TenantContext, from?: Date) {
    const mine: Prisma.LeadWhereInput = from ? { AND: [leadsVisibleTo(viewer), { createdAt: { gte: from } }] } : leadsVisibleTo(viewer);
    const first = await this.firstStage();
    const waiting = { AND: [mine, this.waiting(first)] };
    const [stages, sources, cards, temperatures, waitingCount, oldest, meetings] = await Promise.all([
      this.db.lead.groupBy({ by: ['stageId'], where: mine, _count: { _all: true }, _sum: { value: true } }),
      this.db.lead.groupBy({ by: ['source'], where: mine, _count: { _all: true } }),
      this.db.lead.groupBy({ by: ['cardId'], where: { AND: [mine, { cardId: { not: null } }] }, _count: { _all: true } }),
      this.db.lead.groupBy({ by: ['temperature'], where: mine, _count: { _all: true } }),
      this.db.lead.count({ where: waiting }),
      this.db.lead.findFirst({ where: waiting, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
      this.meetings(viewer),
    ]);
    const byStage: Record<string, { count: number; value: number }> = {};
    for (const s of stages) {
      const key = s.stageId ?? first;
      if (!key) continue;
      const had = byStage[key] ?? { count: 0, value: 0 };
      byStage[key] = { count: had.count + s._count._all, value: had.value + (s._sum.value ?? 0) };
    }
    return {
      total: stages.reduce((n, s) => n + s._count._all, 0),
      byStage,
      sources: sources.flatMap((s) => (s.source ? [{ source: s.source, count: s._count._all }] : [])).sort((a, b) => b.count - a.count),
      byCard: Object.fromEntries(cards.map((c) => [c.cardId!, c._count._all])),
      byTemperature: Object.fromEntries(temperatures.map((x) => [x.temperature, x._count._all])),
      waiting: waitingCount,
      oldestWaitingAt: oldest?.createdAt ?? null,
      meetings,
    };
  }

  /** The next meetings visitors asked for, soonest first; a declined one is off. */
  private async meetings(viewer: TenantContext) {
    const rows = await this.db.leadActivity.findMany({
      where: {
        type: 'MEETING',
        metadata: { path: ['meetingAt'], gte: new Date().toISOString() },
        // Activities carry no workspace of their own: it is their lead's.
        lead: { AND: [{ orgId: viewer.orgId, deletedAt: null }, leadsVisibleTo(viewer)] },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: { metadata: true, lead: { select: { id: true, name: true, email: true, phone: true } } },
    });
    return rows
      .flatMap((r) => {
        const m = (r.metadata ?? {}) as Record<string, unknown>;
        const at = text(m.meetingAt);
        if (!at || m.status === 'DECLINED') return [];
        return [{ lead: r.lead, at, timezone: text(m.timezone), accepted: m.status === 'ACCEPTED' }];
      })
      .sort((a, b) => a.at.localeCompare(b.at))
      .slice(0, 5);
  }
}
