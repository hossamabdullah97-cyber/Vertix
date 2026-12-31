import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { CardsService } from '../cards/cards.service';
import { LIVE_ORG } from '../common/live-org';
import { PrismaService } from '../prisma/prisma.service';
import { GatewayService } from './gateway.service';

/** Once a start's own work is over. */
const AFTER_MS = 20_000;
const CARDS = 150;
const CHIPS = 150;

/**
 * Soon after a start, reads the cards and chips most likely to be opened, so
 * the copies that stand in for a sleeping database (common/kept.ts) are there
 * before the first visitor, not from the second on. One at a time: it is in
 * nobody's way.
 */
@Injectable()
export class KeepReadyService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(KeepReadyService.name);
  private timer?: NodeJS.Timeout;
  private stopped = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cards: CardsService,
    private readonly gateway: GatewayService,
  ) {}

  onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test' || process.env.KEEP_PUBLIC === '0') return;
    this.timer = setTimeout(() => void this.run().catch((e) => this.logger.warn(`not all kept ready: ${(e as Error).message}`)), AFTER_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }

  async run(): Promise<{ cards: number; chips: number }> {
    const db = this.prisma.client;
    // The chips last tapped with the cards they open, then the cards last worked on.
    const chips = await db.nfcTag.findMany({ where: { status: 'ACTIVE', ...LIVE_ORG }, orderBy: { lastScanAt: { sort: 'desc', nulls: 'last' } }, take: CHIPS, select: { uid: true, card: { select: { slug: true, isPublished: true } } } });
    const recent = await db.card.findMany({ where: { isPublished: true, ...LIVE_ORG }, orderBy: { updatedAt: 'desc' }, take: CARDS, select: { slug: true } });
    const slugs = [...new Set([...chips.flatMap((c) => (c.card?.isPublished ? [c.card.slug] : [])), ...recent.map((c) => c.slug)])];
    for (const { uid } of chips) {
      if (this.stopped) break;
      await this.gateway.resolve(uid, { apiBaseUrl: '', look: true });
    }
    for (const slug of slugs) {
      if (this.stopped) break;
      await this.cards.getPublicBySlug(slug);
    }
    return { cards: slugs.length, chips: chips.length };
  }
}
