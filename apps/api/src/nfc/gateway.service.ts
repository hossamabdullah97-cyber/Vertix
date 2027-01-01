import { type BeforeApplicationShutdown, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { normalizeUid, type ActionType, type NfcResolution } from '@vertex/shared';
import { Prisma } from '@vertex/db';
import { isProgram } from '../analytics/counting';
import { PrismaService } from '../prisma/prisma.service';
import { resolveActionTarget } from './action-resolver';
import { WebhookService } from '../integrations/webhook.service';
import { kept } from '../common/kept';
import { LIVE_ORG } from '../common/live-org';

export interface ScanContext {
  visitorId?: string;
  ip?: string;
  userAgent?: string;
  referrer?: string;
  apiBaseUrl: string; // e.g. http://localhost:4000/api
  /** Only asking where the chip leads: not a tap. */
  look?: boolean;
}

/**
 * A second tap of the same chip by the same phone inside this window is the
 * same visit (a slow page, a double tap, a reload), not another scan.
 */
export const SCAN_DEDUP_MS = 30_000;

/**
 * NFC smart gateway — a 6-stage pipeline executed on every tag tap:
 *   1) Verification    — the tag exists and is enabled
 *   2) Profile resolve — load the published card linked to the tag
 *   3) Attribution     — identify / create the visitor
 *   4) Personalization — pick the action to perform
 *   5) Action engine   — resolve the destination URL
 *   6) Analytics       — record the scan (non-blocking on failure)
 */
@Injectable()
export class GatewayService implements BeforeApplicationShutdown {
  private readonly logger = new Logger(GatewayService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly webhooks: WebhookService,
  ) {}

  private get db() {
    return this.prisma.client;
  }

  async resolve(uid: string, ctx: ScanContext): Promise<NfcResolution> {
    const appUrl = this.config.get<string>(
      'APP_PUBLIC_URL',
      'http://localhost:3000',
    );

    // The URL on the chip carries the serial in whatever spelling the writer
    // used; the registry holds one (see normalizeUid).
    const at = new Date();
    uid = normalizeUid(uid);
    const tapPage = (state: string) => `${appUrl}/tap/${encodeURIComponent(uid)}?s=${state}`;

    // --- Stage 1: Verification ---
    // A chip that is not ours, or that its owner turned off, gets a page
    // saying so rather than an error the visitor's browser shows as raw JSON.
    const tag = await kept.read(`chip:${uid}`, () => this.db.nfcTag.findFirst({ where: { uid, ...LIVE_ORG } }));
    if (!tag || tag.status === 'DISABLED') {
      // One of ours that nobody added yet is in the hands of whoever just got
      // it: they are shown the way to link it, not told it is unknown.
      const issued = tag ? null : await this.db.nfcChip.findUnique({ where: { uid }, select: { status: true } });
      const state = tag ? 'disabled' : issued?.status === 'AVAILABLE' ? 'new' : 'unknown';
      return { tagUid: uid, cardSlug: '', action: null, redirectUrl: tapPage(state), visitorId: ctx.visitorId ?? '', state };
    }

    // --- Stage 2: Profile resolution ---
    const card = tag.cardId
      ? await kept.read(`chip-card:${tag.cardId}`, () => this.db.card.findFirst({
          where: { id: tag.cardId!, isPublished: true, ...LIVE_ORG },
          select: {
            id: true,
            orgId: true,
            slug: true,
            actions: {
              where: { isActive: true, deletedAt: null },
              orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
              select: { type: true, config: true },
            },
          },
        }))
      : null;

    // Not linked to a card yet, or its card is unpublished: a page that says
    // so, with the way to link it for whoever holds it.
    if (!card) {
      const visitorId = ctx.visitorId || randomUUID();
      this.later(() => this.record(tag, null, visitorId, ctx, at));
      return {
        tagUid: uid,
        cardSlug: '',
        action: null,
        redirectUrl: tapPage('unassigned'),
        visitorId,
        state: 'unassigned',
      };
    }

    // The chip rides along in the URL so a lead captured on the card page can
    // be credited to it. The tap and the form submit are separate requests, so
    // without this the link between the two is lost.
    const cardPageUrl = `${appUrl}/c/${card.slug}?t=${encodeURIComponent(uid)}`;
    const vcardUrl = `${ctx.apiBaseUrl}/c/${card.slug}/vcard`;

    // --- Stage 3: Attribution ---
    const visitorId = ctx.visitorId || randomUUID();

    // --- Stage 4: Personalization ---
    // Use the action explicitly flagged primary; otherwise default to the card page.
    const primary = card.actions.find((a) => {
      const cfg = a.config as Record<string, unknown> | null;
      return cfg?.isPrimary === true;
    });

    // --- Stage 5: Action engine ---
    let action: { type: ActionType; target: string } | null = null;
    if (primary) {
      const target = resolveActionTarget(
        { type: primary.type as ActionType, config: primary.config },
        { vcardUrl, cardPageUrl },
      );
      if (target) action = { type: primary.type as ActionType, target };
    }
    const redirectUrl = action?.target ?? cardPageUrl;

    // --- Stage 6: Analytics ---
    // Not waited for: whoever holds the phone is sent on their way, and the
    // tap is written down behind them, with the time it happened.
    this.later(async () => {
      const counted = await this.record(tag, card.id, visitorId, ctx, at);
      // Notify subscribed integrations of the physical tap (best-effort), once
      // per visit like the count, and never for the workspace's own taps.
      if (counted) await this.webhooks
      .emit(tag.orgId, 'nfc.tapped', {
        tagUid: uid,
        cardId: card.id,
        cardSlug: card.slug,
        visitorId,
        redirectUrl,
        repeat: counted === 'repeat',
      })
      .catch(() => undefined);
    });

    return { tagUid: uid, cardSlug: card.slug, action, redirectUrl, visitorId, state: 'ok' };
  }

  /** Taps still being written down. */
  private readonly writing = new Set<Promise<unknown>>();
  private later(work: () => Promise<unknown>) {
    const p: Promise<unknown> = work().catch((err) => this.logger.warn(`Tap not recorded: ${(err as Error).message}`)).finally(() => this.writing.delete(p));
    this.writing.add(p);
  }
  /** Once every tap so far is written down: before the process stops, and in tests. */
  async settled(): Promise<void> {
    await Promise.all(this.writing);
  }
  async beforeApplicationShutdown() {
    await this.settled();
  }

  private async record(tag: { id: string; orgId: string }, cardId: string | null, visitorId: string, ctx: ScanContext, at: Date) {
    if (ctx.look) return false;
    await this.attribute(ctx, visitorId);
    return this.recordScan(tag, cardId, visitorId, ctx, at);
  }

  /** Stage 3 helper — the visitor, made if this is the first of them. */
  private async attribute(ctx: ScanContext, anonymousId: string): Promise<void> {
    try {
      await this.db.visitor.upsert({
        where: { anonymousId },
        update: { device: { userAgent: ctx.userAgent, ip: ctx.ip } },
        create: {
          anonymousId,
          device: { userAgent: ctx.userAgent, ip: ctx.ip },
        },
      });
    } catch (err) {
      this.logger.warn(`Visitor attribution failed: ${(err as Error).message}`);
    }
  }

  /**
   * Stage 6 helper — record the scan event and bump tag counters. Never throws.
   *
   * Nothing is recorded when the tap is the workspace's own (a browser its
   * owner or a colleague was signed in on, see Visitor.userId), or when the
   * same phone tapped this chip moments ago. A tap by someone who had tapped
   * it before is recorded as a repeat: counts of taps say how many people a
   * chip reached, and the repeats are counted on their own.
   *
   * "The same phone" is the same visitor id (kept in a cookie by the web's
   * /t route), or, for a client that sends none, the same address and
   * browser: without the second, reloading the bare URL in a loop would
   * inflate a chip's count and the member's numbers with it.
   *
   * Returns 'new' or 'repeat' for a recorded tap, false otherwise.
   */
  private async recordScan(
    tag: { id: string; orgId: string },
    cardId: string | null,
    visitorId: string,
    ctx: ScanContext,
    at: Date,
  ): Promise<'new' | 'repeat' | false> {
    // A link preview or a crawler following the address is nobody tapping.
    if (ctx.look || isProgram(ctx.userAgent)) return false;
    try {
      const visitor = await this.db.visitor.findFirst({
        where: { anonymousId: visitorId },
        select: { id: true, userId: true },
      });
      if (visitor?.userId) {
        const insider = await this.db.membership.findFirst({
          where: { orgId: tag.orgId, userId: visitor.userId, deletedAt: null },
          select: { id: true },
        });
        if (insider) return false;
      }
      // Who tapped: the phone's own visitor id when it sent one. Address and
      // browser stand in only when it did not, since two people on the same
      // Wi-Fi with the same phone share both and would be taken for one.
      const known = ctx.visitorId && visitor ? visitor.id : null;
      const same = known
        ? Prisma.sql`e."visitorId" = ${known}`
        : ctx.ip
          ? Prisma.sql`e.device->>'ip' = ${ctx.ip} AND e.device->>'userAgent' IS NOT DISTINCT FROM ${ctx.userAgent ?? null}`
          : visitor
            ? Prisma.sql`e."visitorId" = ${visitor.id}`
            : Prisma.sql`false`;
      // One at a time per phone and chip: a phone that reads the chip twice in
      // the same instant is still one tap, and one person.
      const who = known ?? `${ctx.ip ?? visitorId}|${ctx.userAgent ?? ''}`;
      const [, made] = await this.db.$transaction([
        this.db.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${tag.id}:${who}`}, 0))`),
        // Which physical chip produced this scan goes with it: per-chip and
        // per-member reporting both count these rows.
        this.db.$queryRaw<{ repeat: boolean }[]>(Prisma.sql`
          WITH before AS (SELECT max(e."createdAt") AS at FROM events e WHERE e."tagId" = ${tag.id} AND e.type = 'NFC_SCAN' AND ${same}),
          made AS (
            INSERT INTO events (id, "orgId", "cardId", "tagId", "visitorId", type, referrer, device, "repeat", "createdAt")
            SELECT ${randomUUID()}, ${tag.orgId}, ${cardId}, ${tag.id}, ${visitor?.id ?? null}, 'NFC_SCAN', ${ctx.referrer ?? null},
              ${JSON.stringify({ userAgent: ctx.userAgent, ip: ctx.ip })}::jsonb, at IS NOT NULL, ${at}
            FROM before WHERE at IS NULL OR at < ${new Date(at.getTime() - SCAN_DEDUP_MS)}
            RETURNING "repeat"
          )
          UPDATE nfc_tags t SET "activationCount" = t."activationCount" + CASE WHEN made."repeat" THEN 0 ELSE 1 END,
            "repeatTaps" = t."repeatTaps" + CASE WHEN made."repeat" THEN 1 ELSE 0 END, "lastScanAt" = ${at}, "updatedAt" = ${new Date()}
          FROM made WHERE t.id = ${tag.id}
          RETURNING made."repeat"`),
      ]);
      const [tap] = made;
      if (!tap) return false;
      const { repeat } = tap;
      return repeat ? 'repeat' : 'new';
    } catch (err) {
      // Analytics must never break the redirect.
      this.logger.warn(`Scan recording failed: ${(err as Error).message}`);
      return false;
    }
  }
}
