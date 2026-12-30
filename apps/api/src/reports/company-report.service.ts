import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, type TenantContext } from '@vertex/db';
import { FEW_DEALS, REPORT_LISTS, type CompanyPeriod, type CompanyReport, type LostReason, type ReportLead, type ReportList, type ReportPerson, type SaleSource } from '@vertex/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuthThrottleService } from '../auth/auth-throttle.service';
import { NotificationsService } from '../notifications/notifications.service';
import { LEFT } from '../analytics/counting';
import { lastDays, localMidnight, validZone } from '../common/zone';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Nobody has reached out for this long: the lead is waiting. */
const WAITING_AFTER = 2 * DAY;
/** An open deal nobody has touched for this long has gone quiet. */
const QUIET_AFTER = 7 * DAY;
const RETURNED_WITHIN = 7 * DAY;
/** A lead this young with no answer yet says nothing about how fast answers come. */
const TOO_YOUNG = DAY;
/** Reminding the team is once in half a day, whoever presses. */
const REMIND_EVERY = 12 * HOUR;
const PEOPLE = 200;

export const REPORT_DAYS = [30, 90, 365];

/** The workspace's leads and where each stands, for `leads l`, `pipeline_stages s` and `cards c`. */
const FROM_LEADS = Prisma.sql`leads l LEFT JOIN pipeline_stages s ON s.id = l."stageId" LEFT JOIN cards c ON c.id = l."cardId"`;
/** Whose a lead is: the same person the reminders go to (FollowUpService). */
const WHOSE = Prisma.sql`coalesce(l."assignedTo", c."ownerId")`;
const OPEN = Prisma.sql`NOT coalesce(s."isWon" OR s."isLost", false)`;
const IMPORTED = Prisma.sql`coalesce(l.source, '') = 'import'`;

/** How a lead got here: the chip tapped, or how they came to the card just before leaving their details, or who added them. */
const SOURCE = Prisma.sql`CASE
  WHEN ${LEFT} THEN CASE
    WHEN l."tagId" IS NOT NULL OR l.source = 'nfc_scan' THEN 'chip'
    ELSE coalesce((
      SELECT CASE WHEN e.metadata->>'via' IN ('qr', 'signature', 'video') THEN e.metadata->>'via' END
      FROM events e WHERE e."visitorId" = l."visitorId" AND e."cardId" = l."cardId" AND e.type = 'VIEW' AND e."createdAt" <= l."createdAt" + interval '1 minute'
      -- By the visitor's few events, not back through all of the card's: "+ 0" keeps the card's date index out of it.
      ORDER BY e."createdAt" + interval '0' DESC LIMIT 1), 'link') END
  WHEN l.source = 'import' THEN 'import'
  WHEN l.source = 'zapier' THEN 'integration'
  ELSE 'team' END`;

/** When a won or lost lead got there: its last move to that stage, or its arrival when it came in there. */
const CLOSED_AT = Prisma.sql`coalesce((
  SELECT max(a."createdAt") FROM lead_activities a WHERE a."leadId" = l.id AND a.type = 'STAGE_CHANGE' AND a.metadata->>'to' = l."stageId"), l."createdAt")`;

const whole = (v: unknown) => Math.round(Number(v ?? 0));

/**
 * What the people running a company ask of it: what needs doing now, what the
 * period brought and sold, who answers how fast, what sells, whether the last
 * exhibition paid for itself, why deals are lost, and what the open ones may
 * bring. A deal belongs to the period it was won or lost in, and to the stage
 * it stands in today: one won by mistake and put back is not counted.
 */
@Injectable()
export class CompanyReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
    private readonly throttle: AuthThrottleService,
  ) {}

  private get db() {
    return this.prisma.client;
  }

  private get home() {
    const zone = this.config.get<string>('DEFAULT_TIMEZONE');
    return validZone(zone) ? zone : 'Africa/Cairo';
  }

  /** For a company's or a team's workspace; one person's own has no team to report on. */
  private async company(orgId: string) {
    const org = await this.db.organization.findUnique({ where: { id: orgId }, select: { kind: true } });
    if (org?.kind !== 'TEAM') throw new NotFoundException('The company report is for team workspaces');
  }

  /** The lists the to-dos count, each as a condition and the moment it is about. */
  private async lists(orgId: string, now: Date): Promise<Record<ReportList, { where: Prisma.Sql; since: Prisma.Sql }>> {
    const stages = await this.db.pipelineStage.findMany({ where: { orgId }, orderBy: { order: 'asc' }, select: { id: true, isWon: true, isLost: true } });
    // Not picked up yet: in the first stage, or in none.
    const fresh = Prisma.sql`(l."stageId" IS NULL OR l."stageId" = ${stages[0]?.id ?? ''})`;
    // Past being new and being contacted, or with a value on it: a deal, not only a name.
    const working = stages.filter((s) => !s.isWon && !s.isLost).map((s) => s.id);
    const far = working.slice(working.length > 2 ? 2 : 1);
    const along = far.length ? Prisma.sql`coalesce(l."stageId" IN (${Prisma.join(far)}), false)` : Prisma.sql`false`;
    const touched = Prisma.sql`greatest(l."createdAt", l."lastContactedAt", (SELECT max(a."createdAt") FROM lead_activities a WHERE a."leadId" = l.id AND a.type <> 'SCORE_CHANGE'))`;
    const waiting = Prisma.sql`(l."firstContactedAt" IS NULL AND ${fresh} AND ${OPEN} AND NOT ${IMPORTED} AND l."createdAt" <= ${new Date(now.getTime() - WAITING_AFTER)})`;
    return {
      waiting: { where: waiting, since: Prisma.sql`l."createdAt"` },
      quiet: {
        where: Prisma.sql`${OPEN} AND (l.value > 0 OR ${along}) AND NOT ${waiting} AND ${touched} <= ${new Date(now.getTime() - QUIET_AFTER)}
          AND NOT EXISTS (SELECT 1 FROM tasks k WHERE k."leadId" = l.id AND k."deletedAt" IS NULL AND NOT k.completed AND k."dueDate" > ${now})
          AND NOT EXISTS (SELECT 1 FROM follow_ups f WHERE f."leadId" = l.id AND f.status = 'ON')`,
        since: touched,
      },
      returned: {
        // The visit they left their details on is not coming back.
        where: Prisma.sql`${OPEN} AND l."lastVisitAt" > ${new Date(now.getTime() - RETURNED_WITHIN)} AND l."lastVisitAt" >= l."createdAt" + interval '30 minutes'
          AND l."lastVisitAt" > coalesce(l."lastContactedAt", l."createdAt") AND NOT ${waiting}`,
        since: Prisma.sql`l."lastVisitAt"`,
      },
      unexplained: { where: Prisma.sql`coalesce(s."isLost", false) AND l."lostReason" IS NULL AND ${CLOSED_AT} >= ${new Date(now.getTime() - 90 * DAY)}`, since: CLOSED_AT },
      unvalued: { where: Prisma.sql`${OPEN} AND ${along} AND l.value = 0`, since: touched },
    };
  }

  private async people(ids: (string | null)[]): Promise<Map<string, ReportPerson>> {
    const users = await this.db.user.findMany({ where: { id: { in: [...new Set(ids.filter((x): x is string => !!x))] } }, select: { id: true, name: true, email: true, avatarUrl: true } });
    return new Map(users.map((u) => [u.id, u]));
  }

  async report(tenant: TenantContext, days: number, tz?: string, now = new Date()): Promise<CompanyReport> {
    const orgId = tenant.orgId;
    await this.company(orgId);
    const zone = validZone(tz) ? tz : this.home;
    const { from, before, keys } = lastDays(zone, days, now);
    // As much of the period before as has passed of this one.
    const beforeTo = new Date(Math.min(from.getTime(), before.getTime() + (now.getTime() - from.getTime())));
    const mine = Prisma.sql`l."orgId" = ${orgId} AND l."deletedAt" IS NULL`;
    const lists = await this.lists(orgId, now);

    /** Hours to the first answer, never for the unanswered; the young unanswered are left out. */
    const wait = Prisma.sql`CASE WHEN l."firstContactedAt" IS NULL THEN 'Infinity'::float8 ELSE greatest(0, extract(epoch FROM l."firstContactedAt" - l."createdAt") / 3600)::float8 END`;
    const timed = Prisma.sql`(l."firstContactedAt" IS NOT NULL OR l."createdAt" <= ${new Date(now.getTime() - TOO_YOUNG)})`;
    const half = Prisma.sql`nullif(percentile_disc(0.5) WITHIN GROUP (ORDER BY ${wait}) FILTER (WHERE ${timed}), 'Infinity'::float8)`;

    type Came = { leads: number; timed: number; hours: number | null };
    type Ended = { won: number; value: number; lost: number };
    const came = (a: Date, b: Date) => this.db.$queryRaw<Came[]>`
      SELECT count(*)::int AS leads, count(*) FILTER (WHERE ${timed})::int AS timed, ${half} AS hours
      FROM leads l WHERE ${mine} AND NOT ${IMPORTED} AND l."createdAt" >= ${a} AND l."createdAt" < ${b}`;
    /** Won and lost leads, with when. */
    const closed = Prisma.sql`(SELECT l.id, l.value, l."lostReason", s."isWon", ${CLOSED_AT} AS at FROM leads l JOIN pipeline_stages s ON s.id = l."stageId" AND (s."isWon" OR s."isLost") WHERE ${mine})`;
    const ended = (a: Date, b: Date) => this.db.$queryRaw<Ended[]>`
      SELECT count(*) FILTER (WHERE "isWon")::int AS won, coalesce(sum(value) FILTER (WHERE "isWon"), 0)::float8 AS value, count(*) FILTER (WHERE NOT "isWon")::int AS lost
      FROM ${closed} x WHERE at >= ${a} AND at < ${b}`;
    const count = (k: ReportList) => this.db.$queryRaw<{ n: number; value: number }[]>`
      SELECT count(*)::int AS n, coalesce(sum(l.value), 0)::float8 AS value FROM ${FROM_LEADS} WHERE ${mine} AND ${lists[k].where}`;

    const [cameNow, cameBefore, endedNow, endedBefore, year, [imported], waitingRows, [quiet], [returned], [unexplained], [unvalued], memberRows, sourceRows, lost, [open], occasion] = await Promise.all([
      came(from, now),
      came(before, beforeTo),
      ended(from, now),
      ended(before, beforeTo),
      ended(new Date(now.getTime() - 365 * DAY), now),
      this.db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM leads l WHERE ${mine} AND ${IMPORTED} AND l."createdAt" >= ${from} AND l."createdAt" < ${now}`,
      this.db.$queryRaw<{ whose: string | null; n: number }[]>`SELECT ${WHOSE} AS whose, count(*)::int AS n FROM ${FROM_LEADS} WHERE ${mine} AND ${lists.waiting.where} GROUP BY 1 ORDER BY 2 DESC, 1`,
      count('quiet'),
      count('returned'),
      count('unexplained'),
      count('unvalued'),
      this.db.$queryRaw<{ whose: string | null; leads: number; timed: number; hours: number | null }[]>`
        SELECT ${WHOSE} AS whose, count(*)::int AS leads, count(*) FILTER (WHERE ${timed})::int AS timed, ${half} AS hours
        FROM ${FROM_LEADS} WHERE ${mine} AND NOT ${IMPORTED} AND l."createdAt" >= ${from} AND l."createdAt" < ${now} GROUP BY 1`,
      // Leads that came in the period beside deals won in it, so each column adds up to its tile.
      this.db.$queryRaw<{ source: SaleSource; leads: number; won: number; value: number }[]>`
        SELECT source, count(*) FILTER (WHERE came)::int AS leads, count(*) FILTER (WHERE won)::int AS won, coalesce(sum(value) FILTER (WHERE won), 0)::float8 AS value FROM (
          SELECT ${SOURCE} AS source, l.value, l."createdAt" >= ${from} AND l."createdAt" < ${now} AS came,
                 x.id IS NOT NULL AS won
          FROM leads l LEFT JOIN ${closed} x ON x.id = l.id AND x."isWon" AND x.at >= ${from} AND x.at < ${now}
          WHERE ${mine} AND ((l."createdAt" >= ${from} AND l."createdAt" < ${now}) OR x.id IS NOT NULL)) y
        GROUP BY 1 ORDER BY 4 DESC, 3 DESC, 2 DESC, 1`,
      this.db.$queryRaw<{ reason: LostReason | null; count: number }[]>`
        SELECT "lostReason" AS reason, count(*)::int AS count FROM ${closed} x WHERE NOT "isWon" AND at >= ${from} AND at < ${now} GROUP BY 1 ORDER BY 1 IS NULL, 2 DESC, 1`,
      this.db.$queryRaw<{ n: number; value: number; unvalued: number }[]>`
        SELECT count(*) FILTER (WHERE l.value > 0)::int AS n, coalesce(sum(l.value), 0)::float8 AS value, count(*) FILTER (WHERE ${lists.unvalued.where})::int AS unvalued
        FROM ${FROM_LEADS} WHERE ${mine} AND ${OPEN}`,
      this.occasion(orgId, now),
    ]);

    const period = (c?: Came, e?: Ended): CompanyPeriod => ({
      leads: c?.leads ?? 0,
      won: e?.won ?? 0,
      value: whole(e?.value),
      lost: e?.lost ?? 0,
      replyHours: this.hours(c?.hours),
      timed: c?.timed ?? 0,
    });

    const who = await this.people([...memberRows.map((m) => m.whose), ...waitingRows.map((w) => w.whose)]);
    const waitingOf = new Map(waitingRows.map((w) => [w.whose, w.n]));
    const members: CompanyReport['members'] = [...new Set([...memberRows.map((m) => m.whose), ...waitingRows.map((w) => w.whose)])]
      .map((id) => {
        const m = memberRows.find((x) => x.whose === id);
        return { person: id ? (who.get(id) ?? null) : null, leads: m?.leads ?? 0, replyHours: this.hours(m?.hours), timed: m?.timed ?? 0, waiting: waitingOf.get(id) ?? 0 };
      })
      // Fastest first; those with half still unanswered after them, then those with nothing to time, and nobody's last.
      .sort((a, b) => Number(!a.person) - Number(!b.person) || Number(!a.timed) - Number(!b.timed) || (a.replyHours ?? Infinity) - (b.replyHours ?? Infinity) || b.leads - a.leads || 0);

    const top = waitingRows.find((w) => w.whose && who.has(w.whose));
    const waiting = waitingRows.reduce((n, w) => n + w.n, 0);
    let from_: { name: string; count: number } | null = null;
    if (waiting && occasion) {
      const [r] = await this.db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM ${FROM_LEADS} WHERE ${mine} AND ${lists.waiting.where} AND l."createdAt" >= ${occasion.from} AND l."createdAt" < ${occasion.to}`;
      if (r?.n) from_ = { name: occasion.shown.name, count: r.n };
    }

    const closedInYear = (year[0]?.won ?? 0) + (year[0]?.lost ?? 0);
    const openValue = whole(open?.value);
    return {
      days,
      zone,
      from: keys[0]!,
      to: keys[keys.length - 1]!,
      todo: {
        waiting: { count: waiting, top: top ? { person: who.get(top.whose!)!, count: top.n } : null, occasion: from_ },
        quiet: { count: quiet?.n ?? 0, value: whole(quiet?.value) },
        returned: { count: returned?.n ?? 0 },
        unexplained: { count: unexplained?.n ?? 0 },
        unvalued: { count: unvalued?.n ?? 0 },
      },
      now: period(cameNow[0], endedNow[0]),
      before: period(cameBefore[0], endedBefore[0]),
      imported: imported?.n ?? 0,
      members,
      sources: sourceRows.map((r) => ({ ...r, value: whole(r.value) })),
      occasion: occasion?.shown ?? null,
      lost,
      forecast: {
        open: { count: open?.n ?? 0, value: openValue, unvalued: open?.unvalued ?? 0 },
        year: { won: year[0]?.won ?? 0, closed: closedInYear },
        expected: closedInYear >= FEW_DEALS && openValue > 0 ? Math.round((openValue * (year[0]?.won ?? 0)) / closedInYear) : null,
      },
    };
  }

  private hours(h: number | null | undefined) {
    return h === null || h === undefined || !Number.isFinite(Number(h)) ? null : Math.round(Number(h) * 100) / 100;
  }

  /** The last occasion to have started, what it cost, and what its days brought so far. */
  private async occasion(orgId: string, now: Date) {
    const today = new Date(now.getTime());
    const o = (
      await this.db.occasion.findMany({ where: { orgId, startsOn: { lte: new Date(today.getTime() + DAY), gte: new Date(today.getTime() - 366 * DAY) } }, orderBy: [{ startsOn: 'desc' }, { createdAt: 'desc' }], take: 5 })
    )
      .map((x) => ({ x, from: this.midnight(x.startsOn), to: this.midnight(x.endsOn, 1) }))
      .find((y) => y.from <= now);
    if (!o) return null;
    const [r] = await this.db.$queryRaw<{ leads: number; won: number; wonValue: number; open: number; openValue: number }[]>`
      SELECT count(*)::int AS leads,
             count(*) FILTER (WHERE s."isWon")::int AS won, coalesce(sum(l.value) FILTER (WHERE s."isWon"), 0)::float8 AS "wonValue",
             count(*) FILTER (WHERE ${OPEN} AND l.value > 0)::int AS open, coalesce(sum(l.value) FILTER (WHERE ${OPEN}), 0)::float8 AS "openValue"
      FROM ${FROM_LEADS} WHERE l."orgId" = ${orgId} AND l."deletedAt" IS NULL AND l."createdAt" >= ${o.from} AND l."createdAt" < ${o.to}`;
    const key = (d: Date) => d.toISOString().slice(0, 10);
    return {
      from: o.from,
      to: o.to,
      shown: {
        id: o.x.id,
        name: o.x.name,
        startsOn: key(o.x.startsOn),
        endsOn: key(o.x.endsOn),
        cost: o.x.cost,
        leads: r?.leads ?? 0,
        won: { count: r?.won ?? 0, value: whole(r?.wonValue) },
        open: { count: r?.open ?? 0, value: whole(r?.openValue) },
      },
    };
  }

  /** Midnight where the occasion was held, as its own report counts. */
  private midnight(d: Date, plus = 0) {
    return localMidnight(this.home, d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + plus);
  }

  /** The leads behind one of the numbers, the latest first; `member`: one person's, or 'none' for nobody's. */
  async list(tenant: TenantContext, key: string, member?: string, now = new Date()): Promise<{ total: number; items: ReportLead[] }> {
    if (!REPORT_LISTS.includes(key as ReportList)) throw new NotFoundException('No such list');
    const orgId = tenant.orgId;
    await this.company(orgId);
    const { where, since } = (await this.lists(orgId, now))[key as ReportList];
    const whose = member === 'none' ? Prisma.sql`AND ${WHOSE} IS NULL` : member ? Prisma.sql`AND ${WHOSE} = ${member}` : Prisma.empty;
    const rows = await this.db.$queryRaw<(Omit<ReportLead, 'person' | 'createdAt' | 'since'> & { whose: string | null; createdAt: Date; since: Date; total: number })[]>`
      SELECT l.id, l.name, l.company, l.email, l.phone, l."photoUrl", l.value, l."createdAt", ${SOURCE} AS source, ${WHOSE} AS whose, ${since} AS since, count(*) OVER ()::int AS total
      FROM ${FROM_LEADS} WHERE l."orgId" = ${orgId} AND l."deletedAt" IS NULL AND ${where} ${whose}
      ORDER BY since DESC, l.id LIMIT ${PEOPLE}`;
    const who = await this.people(rows.map((r) => r.whose));
    return {
      total: rows[0]?.total ?? 0,
      items: rows.map(({ whose: w, total: _total, ...r }) => ({ ...r, createdAt: new Date(r.createdAt).toISOString(), since: new Date(r.since).toISOString(), person: w ? (who.get(w) ?? null) : null })),
    };
  }

  /** Tells everyone with leads waiting how many they have: one notification each, not one a lead. */
  async remind(tenant: TenantContext, now = new Date()): Promise<{ people: number; again: boolean; unassigned: number }> {
    const orgId = tenant.orgId;
    await this.company(orgId);
    const { where } = (await this.lists(orgId, now)).waiting;
    const rows = await this.db.$queryRaw<{ whose: string | null; n: number }[]>`
      SELECT ${WHOSE} AS whose, count(*)::int AS n FROM ${FROM_LEADS} WHERE l."orgId" = ${orgId} AND l."deletedAt" IS NULL AND ${where} GROUP BY 1`;
    // Only people still in the workspace, and not the one asking.
    const active = new Set((await this.db.membership.findMany({ where: { orgId, status: 'ACTIVE', userId: { in: rows.flatMap((r) => (r.whose ? [r.whose] : [])) } }, select: { userId: true } })).map((m) => m.userId));
    const due = rows.filter((r) => r.whose && r.whose !== tenant.userId && active.has(r.whose));
    const unassigned = rows.filter((r) => !r.whose || !active.has(r.whose)).reduce((n, r) => n + r.n, 0);
    if (due.length === 0) return { people: 0, again: false, unassigned };
    // Counted before sending, so two managers pressing at once remind once.
    if ((await this.throttle.hit(`report-remind:${orgId}`, REMIND_EVERY)) > 1) return { people: due.length, again: true, unassigned };
    for (const r of due) {
      await this.notifications.notify({
        userId: r.whose!,
        orgId,
        actorId: tenant.userId,
        type: 'leads.waiting',
        category: 'CRM',
        priority: 'HIGH',
        title: r.n === 1 ? 'A lead is waiting for your reply' : `${r.n} leads are waiting for your reply`,
        metadata: { count: r.n },
      });
    }
    return { people: due.length, again: false, unassigned };
  }
}
