import { Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma, type TenantContext } from '@vertex/db';
import { CARD_VIAS } from './card-vias';
import { CONTACT, COUNTED, LEFT, PERSON, TAP_MS, TARGET, VISIT_MS, isProgram, onCardsOf, targetOf } from './counting';
import { lastDays } from '../common/zone';
import { PrismaService } from '../prisma/prisma.service';
import { WebhookService } from '../integrations/webhook.service';
import { LIVE_ORG } from '../common/live-org';
import { NotificationsService } from '../notifications/notifications.service';
import { CardActivityService } from './card-activity.service';

const EVENT_TYPES = ['VIEW', 'CLICK', 'SAVE', 'SHARE', 'NFC_SCAN'] as const;
/** What people do with a card. LEFT: they left their details on it. */
const DID = [...EVENT_TYPES, 'LEFT'] as const;
type Did = (typeof DID)[number];
/** A period of more days than this is also read by week. */
const LONG = 60;
/** An event kept on a phone with no signal is taken up to this late. */
const LATE_MS = 7 * 24 * 60 * 60 * 1000;

const zeros = () => Object.fromEntries(DID.map((k) => [k, 0])) as Record<Did, number>;

/** One period in numbers. */
export interface Measure {
  /** How many different people did each thing. */
  people: Record<Did, number>;
  /** How many times it was done: visits, presses, taps, forms. */
  times: Record<Did, number>;
  /** Taps by someone who had tapped the same chip before, of `times.NFC_SCAN`. */
  repeatTaps: number;
  /** Different people who did anything at all. */
  reached: number;
  /** Every lead added, whoever added it; the ones people left themselves are LEFT. */
  leads: number;
}
export interface Numbers {
  days: number;
  zone: string;
  /** The calendar days, oldest first, the last of them today. */
  keys: string[];
  now: Measure;
  /** As many days before, up to the same hour, so a day half gone is set against half a day. */
  before: Measure;
  /** Per day, in the order of `keys`. Someone who came on two days is in both, and once in `now`. */
  daily: { people: Record<Did, number[]>; times: Record<Did, number[]>; leads: number[] };
  /** A long period by week, counted back from today: people once a week. */
  weeks?: { from: string; to: string; people: Record<Did, number>; times: Record<Did, number> }[];
}
/** A lead coming back is told to its owner at most this often. */
export const RETURN_ALERT_MS = 12 * 60 * 60 * 1000;

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly webhooks: WebhookService,
    @Optional() private readonly notifications?: NotificationsService,
    @Optional() private readonly activity?: CardActivityService,
  ) {}

  private get db() {
    return this.prisma.client;
  }

  // -------- Public tracking (no tenant context) --------

  /** Records a public event for a published card. Returns the visitor id used. */
  async track(
    slug: string,
    type: 'VIEW' | 'CLICK' | 'SAVE' | 'SHARE',
    visitorId: string | undefined,
    ctx: { ip?: string; userAgent?: string; referrer?: string; metadata?: Record<string, unknown>; viewerId?: string; ago?: number },
  ): Promise<{ visitorId: string }> {
    const anonymousId = visitorId || randomUUID();
    // A search engine or a link preview is nobody.
    if (isProgram(ctx.userAgent)) return { visitorId: anonymousId };
    const card = await this.db.card.findFirst({
      where: { slug, isPublished: true, ...LIVE_ORG },
      select: { id: true, orgId: true, ownerId: true },
    });
    if (!card) return { visitorId: anonymousId };
    // The card's own people are not its visitors: its owner opening it, or a
    // colleague in the same workspace checking it, counts as nothing.
    if (ctx.viewerId && (await this.isInsider(card, ctx.viewerId))) {
      // And this browser is theirs: a chip it taps later is not counted either.
      if (visitorId) await this.claimVisitor(visitorId, ctx.viewerId);
      return { visitorId: anonymousId };
    }

    try {
      const visitor = await this.db.visitor.upsert({
        where: { anonymousId },
        update: { device: { userAgent: ctx.userAgent, ip: ctx.ip } },
        create: {
          anonymousId,
          device: { userAgent: ctx.userAgent, ip: ctx.ip },
        },
        select: { id: true, userId: true },
      });
      // Signed out since, but a browser of theirs all the same.
      if (visitor.userId && (await this.isInsider(card, visitor.userId))) return { visitorId: anonymousId };

      // Sent late (no signal at the time): it happened then, by how long ago the phone says.
      const late = ctx.ago && ctx.ago > 0 ? Math.min(ctx.ago, LATE_MS) : 0;
      const at = new Date(Date.now() - late);
      if (!(await this.recordOnce(card, visitor.id, type, at, ctx))) return { visitorId: anonymousId };
      // Told only as it happens, not hours after.
      if (late > VISIT_MS) return { visitorId: anonymousId };

      // A lead opening the card again is a client thinking about it.
      if (type === 'VIEW') await this.noteReturn(card, visitor.id);
      // And its owner hears of what people do with it. Not waited for.
      void this.activity?.tell(card, visitor.id, type, ctx.metadata);

      // Fan the public event out to any subscribed integrations. Only the two
      // types that map to a catalogued webhook event are forwarded; the rest
      // (CLICK/SHARE) are analytics-only. Best-effort — never blocks tracking.
      const event =
        type === 'VIEW' ? 'card.viewed' : type === 'SAVE' ? 'contact.saved' : null;
      if (event) {
        void this.webhooks
          .emit(card.orgId, event, {
            cardId: card.id,
            slug,
            visitorId: anonymousId,
            referrer: ctx.referrer ?? null,
          })
          .catch(() => undefined);
      }
    } catch (err) {
      this.logger.warn(`track failed: ${(err as Error).message}`);
    }
    return { visitorId: anonymousId };
  }

  /**
   * Records an event, unless it is the same act again: a reload, the back
   * button, the same button pressed twice, or a send repeated because its
   * answer was lost, within one visit. One at a time per visitor and card, so
   * two that arrive in the same instant are still one. Returns whether it was new.
   */
  private async recordOnce(
    card: { id: string; orgId: string },
    visitorId: string,
    type: 'VIEW' | 'CLICK' | 'SAVE' | 'SHARE',
    at: Date,
    ctx: { ip?: string; userAgent?: string; referrer?: string; metadata?: Record<string, unknown> },
  ): Promise<boolean> {
    // Two statements in one transaction: the second looks once the first has its turn.
    const [, made] = await this.db.$transaction([
      this.db.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${card.id}:${visitorId}`}, 0))`),
      this.db.$executeRaw(Prisma.sql`
        INSERT INTO events (id, "orgId", "cardId", "visitorId", type, referrer, device, metadata, "createdAt")
        SELECT ${randomUUID()}, ${card.orgId}, ${card.id}, ${visitorId}, ${type}::"EventType", ${ctx.referrer ?? null},
          ${JSON.stringify({ userAgent: ctx.userAgent, ip: ctx.ip })}::jsonb, ${ctx.metadata ? JSON.stringify(ctx.metadata) : null}::jsonb, ${at}
        WHERE NOT EXISTS (
          SELECT 1 FROM events e
          WHERE e."cardId" = ${card.id} AND e."visitorId" = ${visitorId} AND e.type = ${type}::"EventType"
            AND e."createdAt" > ${new Date(at.getTime() - VISIT_MS)} AND e."createdAt" < ${new Date(at.getTime() + VISIT_MS)}
            AND ${TARGET} = ${targetOf(type, ctx.metadata)})`),
    ]);
    return made > 0;
  }

  /**
   * A new visit from someone who already left their details on this
   * workspace's cards: their leads remember when they were last here, and
   * whoever looks after them is told (not for the visit they left the details
   * on, and at most twice a day per lead).
   */
  async noteReturn(card: { orgId: string; ownerId: string | null }, visitorId: string, now = new Date()) {
    try {
      const leads = await this.db.lead.findMany({
        where: { orgId: card.orgId, visitorId, deletedAt: null },
        select: { id: true, name: true, company: true, assignedTo: true, cardId: true, createdAt: true },
      });
      for (const lead of leads) {
        await this.db.lead.update({ where: { id: lead.id }, data: { lastVisitAt: now } });
        if (now.getTime() - lead.createdAt.getTime() < VISIT_MS) continue;
        // Claimed in one statement, so two visits at once tell them once.
        const claimed = await this.db.lead.updateMany({
          where: { id: lead.id, OR: [{ returnAlertAt: null }, { returnAlertAt: { lt: new Date(now.getTime() - RETURN_ALERT_MS) } }] },
          data: { returnAlertAt: now },
        });
        const to = lead.assignedTo ?? card.ownerId;
        if (!claimed.count || !to || !this.notifications) continue;
        await this.notifications.notify({
          userId: to,
          orgId: card.orgId,
          type: 'lead.returned',
          category: 'CRM',
          priority: 'HIGH',
          title: 'A lead is back on your card',
          body: lead.name ?? '',
          metadata: { leadId: lead.id, name: lead.name, company: lead.company },
        });
      }
    } catch (err) {
      this.logger.warn(`return visit failed: ${(err as Error).message}`);
    }
  }

  /**
   * Records that a browser belongs to this account, so the gateway can leave
   * out the chip taps of a workspace's own people (Visitor.userId). Never throws.
   */
  async claimVisitor(anonymousId: string, userId: string): Promise<void> {
    try {
      await this.db.visitor.upsert({
        where: { anonymousId },
        update: { userId },
        create: { anonymousId, userId },
      });
    } catch (err) {
      this.logger.warn(`visitor claim failed: ${(err as Error).message}`);
    }
  }

  private async isInsider(card: { orgId: string; ownerId: string | null }, userId: string): Promise<boolean> {
    if (card.ownerId === userId) return true;
    const member = await this.db.membership.findFirst({ where: { orgId: card.orgId, userId }, select: { id: true } });
    return !!member;
  }

  // -------- Reports (org-scoped; orgId passed explicitly for raw SQL safety) --------
  //
  // A member's reports cover their own cards and chips; anyone above sees the
  // whole workspace. `mine` is the member's user id, or undefined for managers.

  /** Whose reports these are: the member themself, or the whole workspace. */
  static ownerOf(viewer: TenantContext): string | undefined {
    return viewer.role === 'EMPLOYEE' ? viewer.userId : undefined;
  }

  /**
   * Everything a period adds up to, in whole and by calendar day in `zone`,
   * from one reading, so no two numbers on a page can disagree. `to` itself is
   * left out: the instant one period ends is the instant the next begins.
   * Raw SQL bypasses the tenant extension, so the workspace is named here.
   */
  private async measure(orgId: string, from: Date, to: Date, zone: string, mine?: string, weeksTo?: string): Promise<{ all: Measure; byDay: Map<string, Measure> }> {
    // The day it was there; or, by week, the last day of the week counted back from `weeksTo`.
    const local = (at: Prisma.Sql) => Prisma.sql`(((${at} AT TIME ZONE 'UTC') AT TIME ZONE ${zone})::date)`;
    const bucket = (at: Prisma.Sql) =>
      weeksTo ? Prisma.sql`to_char(${weeksTo}::date - ((${weeksTo}::date - ${local(at)}) / 7) * 7, 'YYYY-MM-DD')` : Prisma.sql`to_char(${local(at)}, 'YYYY-MM-DD')`;
    const [events, leads] = await Promise.all([
      this.db.$queryRaw<{ day: string | null; type: Did | null; people: number; times: number; repeats: number }[]>(Prisma.sql`
        SELECT day, type, count(DISTINCT person)::int AS people, count(*)::int AS times, count(*) FILTER (WHERE again)::int AS repeats
        FROM (
          SELECT ${bucket(Prisma.sql`e."createdAt"`)} AS day, e.type::text AS type, ${PERSON} AS person, e."repeat" AS again
          FROM events e
          WHERE e."orgId" = ${orgId} AND e."createdAt" >= ${from} AND e."createdAt" < ${to} AND ${COUNTED} ${onCardsOf(mine)}
        ) x
        GROUP BY GROUPING SETS ((day, type), (day), (type), ())`),
      this.db.$queryRaw<{ day: string | null; people: number; times: number; leads: number }[]>(Prisma.sql`
        SELECT day, count(DISTINCT who) FILTER (WHERE theirs)::int AS people, count(*) FILTER (WHERE theirs)::int AS times, count(*)::int AS leads
        FROM (
          SELECT ${bucket(Prisma.sql`l."createdAt"`)} AS day, ${CONTACT} AS who, coalesce(${LEFT}, false) AS theirs
          FROM leads l
          WHERE l."orgId" = ${orgId} AND l."deletedAt" IS NULL AND l."createdAt" >= ${from} AND l."createdAt" < ${to}
            ${mine ? Prisma.sql`AND (l."assignedTo" = ${mine} OR l."cardId" IN (SELECT id FROM cards WHERE "ownerId" = ${mine}))` : Prisma.empty}
        ) x
        GROUP BY GROUPING SETS ((day), ())`),
    ]);
    const none = (): Measure => ({ people: zeros(), times: zeros(), repeatTaps: 0, reached: 0, leads: 0 });
    const all = none();
    const byDay = new Map<string, Measure>();
    const of = (day: string | null) => {
      if (day === null) return all;
      let m = byDay.get(day);
      if (!m) byDay.set(day, (m = none()));
      return m;
    };
    for (const r of events) {
      const m = of(r.day);
      if (r.type === null) m.reached = r.people;
      else {
        m.people[r.type] = r.people;
        m.times[r.type] = r.times;
        if (r.type === 'NFC_SCAN') m.repeatTaps = r.repeats;
      }
    }
    for (const r of leads) {
      const m = of(r.day);
      m.people.LEFT = r.people;
      m.times.LEFT = r.times;
      m.leads = r.leads;
    }
    return { all, byDay };
  }

  /** The last `days` calendar days where the reader is, against as many before them. */
  async numbers(orgId: string, days: number, zone: string, mine?: string, now = new Date()): Promise<Numbers> {
    const { from, before, keys } = lastDays(zone, days, now);
    const until = new Date(Math.min(before.getTime() + (now.getTime() - from.getTime()), from.getTime()));
    // Up to the next instant: what happened this very moment is in.
    const to = new Date(now.getTime() + 1);
    const [cur, prev, byWeek] = await Promise.all([
      this.measure(orgId, from, to, zone, mine),
      this.measure(orgId, before, until, zone, mine),
      days > LONG ? this.measure(orgId, from, to, zone, mine, keys.at(-1)) : null,
    ]);
    const weeks: NonNullable<Numbers['weeks']> = [];
    for (let end = keys.length - 1; byWeek && end >= 0; end -= 7) {
      const w = byWeek.byDay.get(keys[end]!);
      weeks.unshift({ from: keys[Math.max(0, end - 6)]!, to: keys[end]!, people: w?.people ?? zeros(), times: w?.times ?? zeros() });
    }
    const per = (pick: (m: Measure) => number) => keys.map((k) => (cur.byDay.has(k) ? pick(cur.byDay.get(k)!) : 0));
    const each = (side: 'people' | 'times') => Object.fromEntries(DID.map((d) => [d, per((m) => m[side][d])])) as Record<Did, number[]>;
    return { days, zone, keys, now: cur.all, before: prev.all, daily: { people: each('people'), times: each('times'), leads: per((m) => m.leads) }, ...(byWeek ? { weeks } : {}) };
  }

  async overview(orgId: string, from: Date, to: Date, mine?: string) {
    const { all } = await this.measure(orgId, from, to, 'UTC', mine);
    const totals = Object.fromEntries(EVENT_TYPES.map((t) => [t, all.times[t]])) as Record<string, number>;
    // A chip's taps count the people who tapped it; their later taps are repeats.
    totals.NFC_SCAN = all.times.NFC_SCAN - all.repeatTaps;
    return {
      totals,
      people: all.people,
      repeatTaps: all.repeatTaps,
      uniqueVisitors: all.reached,
      leads: all.leads,
      from: from.toISOString(),
      to: to.toISOString(),
    };
  }

  /** Per day of `zone`; days on which nothing happened are left out. */
  async timeseries(orgId: string, from: Date, to: Date, mine?: string, zone = 'UTC') {
    const { byDay } = await this.measure(orgId, from, to, zone, mine);
    return [...byDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, m]) => ({
        day,
        VIEW: m.times.VIEW,
        CLICK: m.times.CLICK,
        SAVE: m.times.SAVE,
        SHARE: m.times.SHARE,
        NFC_SCAN: m.times.NFC_SCAN - m.repeatTaps,
        LEADS: m.leads,
        people: m.people,
        reached: m.reached,
      }));
  }

  /** Every card over its whole life, and all of them together under "_": how many people did each thing, and how many times. */
  async allCards(orgId: string, mine?: string, cardId?: string) {
    const only = cardId ? Prisma.sql`AND e."cardId" = ${cardId}` : Prisma.empty;
    const [events, left] = await Promise.all([
      this.db.$queryRaw<{ card: string; type: Did; people: number; times: number; repeats: number }[]>(Prisma.sql`
        SELECT coalesce(card, '_') AS card, type, count(DISTINCT person)::int AS people, count(*)::int AS times, count(*) FILTER (WHERE again)::int AS repeats
        FROM (
          SELECT e."cardId" AS card, e.type::text AS type, ${PERSON} AS person, e."repeat" AS again
          FROM events e JOIN cards c ON c.id = e."cardId" AND c."deletedAt" IS NULL
          WHERE e."orgId" = ${orgId} AND ${COUNTED} ${onCardsOf(mine)} ${only}
        ) x
        GROUP BY GROUPING SETS ((card, type), (type))`),
      this.db.$queryRaw<{ card: string; people: number; times: number }[]>(Prisma.sql`
        SELECT coalesce(card, '_') AS card, count(DISTINCT who)::int AS people, count(*)::int AS times FROM (
        SELECT l."cardId" AS card, ${CONTACT} AS who
        FROM leads l JOIN cards c ON c.id = l."cardId" AND c."deletedAt" IS NULL WHERE l."orgId" = ${orgId} AND l."deletedAt" IS NULL AND l."cardId" IS NOT NULL AND ${LEFT}
          ${mine ? Prisma.sql`AND l."cardId" IN (SELECT id FROM cards WHERE "ownerId" = ${mine})` : Prisma.empty}
          ${cardId ? Prisma.sql`AND l."cardId" = ${cardId}` : Prisma.empty}
        ) x GROUP BY GROUPING SETS ((card), ())`),
    ]);
    const out: Record<string, Pick<Measure, 'people' | 'times' | 'repeatTaps'>> = {};
    const of = (id: string) => (out[id] ??= { people: zeros(), times: zeros(), repeatTaps: 0 });
    for (const r of events) {
      of(r.card).people[r.type] = r.people;
      of(r.card).times[r.type] = r.times;
      if (r.type === 'NFC_SCAN') of(r.card).repeatTaps = r.repeats;
    }
    for (const r of left) {
      of(r.card).people.LEFT = r.people;
      of(r.card).times.LEFT = r.times;
    }
    return out;
  }

  /** Lifetime counts for a single card, keyed by event type; `people` counts each person once. */
  async cardStats(orgId: string, cardId: string, mine?: string) {
    if (mine && !(await this.db.card.findFirst({ where: { id: cardId, ownerId: mine }, select: { id: true } }))) {
      throw new NotFoundException('Card not found');
    }
    const c = (await this.allCards(orgId, mine, cardId))[cardId] ?? { people: zeros(), times: zeros(), repeatTaps: 0 };
    return { VIEW: c.times.VIEW, CLICK: c.times.CLICK, SAVE: c.times.SAVE, SHARE: c.times.SHARE, NFC_SCAN: c.times.NFC_SCAN - c.repeatTaps, people: c.people };
  }

  /** The cards most people opened. */
  async topCards(orgId: string, from: Date, to: Date, limit = 5, mine?: string) {
    const rows = await this.db.$queryRaw<{ cardId: string; slug: string | null; people: number; events: number }[]>(Prisma.sql`
      SELECT e."cardId", max(c.slug) FILTER (WHERE c."deletedAt" IS NULL) AS slug, count(DISTINCT ${PERSON})::int AS people, count(*)::int AS events
      FROM events e LEFT JOIN cards c ON c.id = e."cardId"
      WHERE e."orgId" = ${orgId} AND e."cardId" IS NOT NULL AND e.type = 'VIEW' AND e."createdAt" >= ${from} AND e."createdAt" < ${to} AND ${COUNTED} ${onCardsOf(mine)}
      GROUP BY 1 ORDER BY people DESC, events DESC, 1 LIMIT ${limit}`);
    // slug null: the card has since been deleted (the page says so in its language).
    return rows;
  }

  /**
   * Per-chip performance: how many people each piece of hardware reached, how
   * many taps that took, and how many clients came of it. A chip tapped twenty
   * times by one person has reached one person, not twenty.
   */
  async tagPerformance(orgId: string, from: Date, to: Date, limit = 50, mine?: string) {
    // A member's chips are the ones handed to them.
    const rows = await this.db.$queryRaw<{ tagId: string; people: number; scans: number; repeats: number; leads: number }[]>(Prisma.sql`
      SELECT e."tagId", count(DISTINCT ${PERSON})::int AS people, count(*) FILTER (WHERE NOT e."repeat")::int AS scans, count(*) FILTER (WHERE e."repeat")::int AS repeats,
        (SELECT count(DISTINCT ${CONTACT})::int FROM leads l WHERE l."tagId" = e."tagId" AND l."deletedAt" IS NULL AND l."createdAt" >= ${from} AND l."createdAt" < ${to}) AS leads
      FROM events e
      WHERE e."orgId" = ${orgId} AND e."tagId" IS NOT NULL AND e.type = 'NFC_SCAN' AND e."createdAt" >= ${from} AND e."createdAt" < ${to} AND ${COUNTED}
        ${mine ? Prisma.sql`AND e."tagId" IN (SELECT id FROM nfc_tags WHERE "assignedUserId" = ${mine})` : Prisma.empty}
      GROUP BY e."tagId" ORDER BY people DESC, count(*) DESC, e."tagId" LIMIT ${limit}`);
    if (!rows.length) return [];
    const tags = await this.db.nfcTag.findMany({
      where: { id: { in: rows.map((r) => r.tagId) } },
      select: {
        id: true,
        uid: true,
        hardwareType: true,
        lastScanAt: true,
        assignedUser: { select: { id: true, name: true, email: true } },
        card: { select: { id: true, slug: true } },
      },
    });
    const tagById = new Map(tags.map((t) => [t.id, t]));
    return rows.map((r) => {
      const tag = tagById.get(r.tagId);
      return {
        tagId: r.tagId,
        uid: tag?.uid ?? null,
        hardwareType: tag?.hardwareType ?? null,
        holder: tag?.assignedUser ?? null,
        cardSlug: tag?.card?.slug ?? null,
        // Taps by people new to the chip, and the repeat taps of people who had been.
        scans: r.scans,
        repeats: r.repeats,
        visitors: r.people,
        leads: r.leads,
        lastScanAt: tag?.lastScanAt?.toISOString() ?? null,
      };
    });
  }

  /**
   * Per-member standings: the chips they carry and their taps, the people
   * reached, the clients they brought in, and how many of those were won.
   *
   * A client is credited to whoever brought them: the holder of the chip that
   * was tapped (NfcTag.assignedUserId, so a member is credited for the chip in
   * their pocket even on someone else's card), otherwise the owner of the card
   * whose link, QR code or form they came through, otherwise whoever added
   * them (a paper card scanned, a name typed in). Members with a card but no
   * chip are ranked too.
   *
   * Ordered by clients won, then clients, then people reached: a member whose
   * card is opened constantly but closes nothing should not lead the table.
   */
  async memberPerformance(orgId: string, from: Date, to: Date, mine?: string) {
    const own = (who: Prisma.Sql) => (mine ? Prisma.sql`AND ${who} = ${mine}` : Prisma.empty);
    const [holders, reached, leads] = await Promise.all([
      this.db.$queryRaw<{ who: string; tags: number }[]>(Prisma.sql`
        SELECT who, sum(tags)::int AS tags FROM (
          SELECT "assignedUserId" AS who, count(*) AS tags FROM nfc_tags WHERE "orgId" = ${orgId} AND "deletedAt" IS NULL AND "assignedUserId" IS NOT NULL GROUP BY 1
          UNION ALL SELECT DISTINCT "ownerId", 0 FROM cards WHERE "orgId" = ${orgId} AND "deletedAt" IS NULL
        ) h WHERE true ${own(Prisma.sql`who`)} GROUP BY who`),
      // Someone who tapped the chip and later opened the link is one person reached. The
      // page a colleague's chip opened is that colleague's visitor, not the card owner's.
      this.db.$queryRaw<{ who: string; people: number; scans: number }[]>(Prisma.sql`
        SELECT who, count(DISTINCT person)::int AS people, count(*) FILTER (WHERE first)::int AS scans FROM (
          SELECT t."assignedUserId" AS who, ${PERSON} AS person, NOT e."repeat" AS first
          FROM events e JOIN nfc_tags t ON t.id = e."tagId"
          WHERE e."orgId" = ${orgId} AND e.type = 'NFC_SCAN' AND e."createdAt" >= ${from} AND e."createdAt" < ${to} AND ${COUNTED}
          UNION ALL
          SELECT c."ownerId", ${PERSON}, false
          FROM events e JOIN cards c ON c.id = e."cardId"
          WHERE e."orgId" = ${orgId} AND e.type = 'VIEW' AND e."createdAt" >= ${from} AND e."createdAt" < ${to} AND ${COUNTED}
            AND NOT EXISTS (
              SELECT 1 FROM events tap JOIN nfc_tags ct ON ct.id = tap."tagId"
              WHERE tap."visitorId" = e."visitorId" AND tap."cardId" = e."cardId" AND tap.type = 'NFC_SCAN'
                AND tap."createdAt" <= e."createdAt" AND tap."createdAt" > e."createdAt" - ${`${TAP_MS} milliseconds`}::interval
                AND ct."assignedUserId" <> c."ownerId")
        ) r WHERE who IS NOT NULL ${own(Prisma.sql`who`)} GROUP BY who`),
      this.db.$queryRaw<{ who: string; leads: number; won: number; value: number }[]>(Prisma.sql`
        SELECT who, count(*)::int AS leads, count(*) FILTER (WHERE won)::int AS won, coalesce(sum(value) FILTER (WHERE won), 0)::float8 AS value FROM (
          SELECT coalesce(t."assignedUserId", c."ownerId", l."assignedTo") AS who, coalesce(s."isWon", false) AS won, l.value
          FROM leads l LEFT JOIN nfc_tags t ON t.id = l."tagId" LEFT JOIN cards c ON c.id = l."cardId" LEFT JOIN pipeline_stages s ON s.id = l."stageId"
          WHERE l."orgId" = ${orgId} AND l."deletedAt" IS NULL AND l."createdAt" >= ${from} AND l."createdAt" < ${to}
        ) x WHERE who IS NOT NULL ${own(Prisma.sql`who`)} GROUP BY who`),
    ]);
    const ids = [...new Set([...holders, ...reached, ...leads].map((r) => r.who))];
    if (!ids.length) return [];
    const users = await this.db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true, avatarUrl: true } });
    const by = <T extends { who: string }>(rows: T[]) => new Map(rows.map((r) => [r.who, r]));
    const [h, r, l] = [by(holders), by(reached), by(leads)];
    return users
      .map((u) => ({
        user: { id: u.id, name: u.name, email: u.email, avatarUrl: u.avatarUrl ?? null },
        tags: h.get(u.id)?.tags ?? 0,
        scans: r.get(u.id)?.scans ?? 0,
        visitors: r.get(u.id)?.people ?? 0,
        leads: l.get(u.id)?.leads ?? 0,
        wonLeads: l.get(u.id)?.won ?? 0,
        wonValue: l.get(u.id)?.value ?? 0,
      }))
      .sort((a, b) => b.wonLeads - a.wonLeads || b.leads - a.leads || b.visitors - a.visitors);
  }

  /**
   * Which of the cards' apps were tapped, most first: each button's kind and
   * where it goes (a website button may be an Instagram), and the payment
   * apps. Told by the button's id, so its address is read here, never sent
   * with the visit.
   */
  async links(orgId: string, from: Date, to: Date, mine?: string) {
    const rows = await this.db.$queryRaw<Array<{ kind: string | null; type: string | null; action: string | null; platform: string | null; count: number; people: number }>>(Prisma.sql`
      SELECT e.metadata->>'kind' AS kind, e.metadata->>'type' AS type, e.metadata->>'actionId' AS action, e.metadata->>'platform' AS platform, count(*)::int AS count, count(DISTINCT ${PERSON})::int AS people
      FROM events e
      WHERE e."orgId" = ${orgId} AND e.type = 'CLICK'
        AND e."createdAt" >= ${from} AND e."createdAt" < ${to}
        AND e.metadata IS NOT NULL AND ${COUNTED}
        ${onCardsOf(mine)}
      GROUP BY 1, 2, 3, 4
      ORDER BY people DESC, count DESC
      LIMIT 200
    `);
    const ids = rows.flatMap((r) => (r.action ? [r.action] : []));
    // Only this workspace's buttons, whatever id a visit claimed; a deleted one still says what it was.
    const actions = ids.length
      ? await this.db.$queryRaw<Array<{ id: string; type: string; url: string | null }>>(Prisma.sql`
          SELECT a.id, a.type::text AS type, a.config->>'url' AS url
          FROM card_actions a JOIN cards c ON c.id = a."cardId"
          WHERE c."orgId" = ${orgId} AND a.id IN (${Prisma.join(ids)})
        `)
      : [];
    const byId = new Map(actions.map((a) => [a.id, a]));
    type Tapped = { type: string; platform: string | null; url: string | null; count: number; people: number };
    return rows.flatMap((r): Tapped[] => {
      if (r.kind === 'payment') return r.platform ? [{ type: 'PAYMENT', platform: r.platform, url: null, count: r.count, people: r.people }] : [];
      const action = r.action ? byId.get(r.action) : undefined;
      const type = action?.type ?? r.type;
      return type ? [{ type, platform: null, url: action?.url ?? null, count: r.count, people: r.people }] : [];
    });
  }

  /**
   * Where the cards' visits came from, most first: the way the owner gave the
   * card out ("qr", "signature", "video"), the site that linked to it, or "direct".
   * The request's own referrer says nothing: it is always the card's page.
   */
  async referrers(orgId: string, from: Date, to: Date, limit = 6, mine?: string) {
    return this.db.$queryRaw<Array<{ referrer: string; events: number; people: number }>>(Prisma.sql`
      SELECT CASE WHEN e.metadata->>'via' IN (${Prisma.join([...CARD_VIAS])}) THEN e.metadata->>'via' ELSE COALESCE(NULLIF(left(e.metadata->>'from', 100), ''), 'direct') END AS referrer, count(*)::int AS events, count(DISTINCT ${PERSON})::int AS people
      FROM events e
      WHERE e."orgId" = ${orgId} AND e.type = 'VIEW'
        AND e."createdAt" >= ${from} AND e."createdAt" < ${to} AND ${COUNTED}
        ${onCardsOf(mine)}
      GROUP BY 1
      ORDER BY people DESC, events DESC
      LIMIT ${limit}
    `);
  }
}
