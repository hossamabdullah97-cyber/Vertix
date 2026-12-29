import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CARD_VIAS } from './card-vias';

/** The same visitor doing the same thing on a card is told once in this long. */
export const ACTION_AGAIN_MS = 12 * 60 * 60 * 1000;
/** Openings this close together are one notification that counts them. */
export const OPENED_TOGETHER_MS = 15 * 60 * 1000;
/** A chip's tap and the page it opens. */
const TAP_MS = 2 * 60 * 1000;
/** The visit an action belongs to. */
const VISIT_MS = 30 * 60 * 1000;
/** Buttons that reach the card's owner; the rest is the Analytics page's to say. */
const REACHES = ['WHATSAPP', 'CALL', 'EMAIL'];

type Card = { id: string; orgId: string; ownerId: string | null };

/**
 * Tells a card's owner what people do with it as it happens: someone saved
 * their number, pressed WhatsApp or call, or (for those who ask for it)
 * opened the card. By name when they left their details before.
 */
@Injectable()
export class CardActivityService {
  private readonly logger = new Logger(CardActivityService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private get db() {
    return this.prisma.client;
  }

  /** Never throws: the visitor's request does not depend on it. */
  async tell(card: Card, visitorId: string, type: string, metadata: Record<string, unknown> | undefined, now = new Date()): Promise<void> {
    if (!card.ownerId) return;
    try {
      if (type === 'VIEW') await this.opened(card, card.ownerId, visitorId, metadata, now);
      else if (type === 'SAVE') await this.acted(card, card.ownerId, visitorId, 'card.saved', null, now);
      else if (type === 'CLICK' && REACHES.includes(String(metadata?.type))) await this.acted(card, card.ownerId, visitorId, 'card.clicked', String(metadata!.type), now);
    } catch (err) {
      this.logger.warn(`card activity failed: ${(err as Error).message}`);
    }
  }

  private async acted(card: Card, userId: string, visitorId: string, type: 'card.saved' | 'card.clicked', action: string | null, now: Date) {
    const said = await this.db.notification.findFirst({
      where: { userId, type, createdAt: { gte: new Date(now.getTime() - ACTION_AGAIN_MS) }, AND: [{ metadata: { path: ['visitorId'], equals: visitorId } }, { metadata: { path: ['cardId'], equals: card.id } }] },
      select: { id: true },
    });
    if (said) return;
    const [lead, via] = await Promise.all([this.who(card, visitorId), this.how(card, visitorId, now)]);
    await this.notifications.notify({
      userId,
      orgId: card.orgId,
      type,
      category: 'CARD',
      pref: 'CARD_ACTIONS',
      priority: 'HIGH',
      title: type === 'card.saved' ? 'Someone saved your contact' : 'Someone reached out from your card',
      body: lead?.name ?? undefined,
      metadata: { cardId: card.id, visitorId, ...(lead ? { leadId: lead.id, name: lead.name } : {}), ...(via ? { via } : {}), ...(action ? { action } : {}) },
    });
  }

  private async opened(card: Card, userId: string, visitorId: string, metadata: Record<string, unknown> | undefined, now: Date) {
    if (!(await this.notifications.wants(userId, 'CARD_OPENED'))) return;
    // Someone who left their details and came back: that is told by itself (lead.returned).
    if (await this.who(card, visitorId)) return;
    // A busy stand is not a hundred notifications: the last one counts them, while it is unread.
    const last = await this.db.notification.findFirst({
      where: { userId, type: 'card.opened', readAt: null, archivedAt: null, createdAt: { gte: new Date(now.getTime() - OPENED_TOGETHER_MS) }, metadata: { path: ['cardId'], equals: card.id } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, metadata: true },
    });
    if (last) {
      const m = (last.metadata ?? {}) as { count?: number };
      const { via: _one, ...rest } = m as Record<string, unknown>;
      await this.db.notification.update({ where: { id: last.id }, data: { metadata: { ...rest, count: (m.count ?? 1) + 1 } as never } });
      return;
    }
    const via = CARD_VIAS.find((v) => v === metadata?.via) ?? (await this.tapped(card, visitorId, now));
    await this.notifications.notify({
      userId,
      orgId: card.orgId,
      type: 'card.opened',
      category: 'CARD',
      pref: 'CARD_OPENED',
      priority: 'LOW',
      title: 'Someone opened your card',
      metadata: { cardId: card.id, count: 1, ...(via ? { via } : {}) },
    });
  }

  /** The lead this visitor became, if they left their details in this workspace. */
  private who(card: Card, visitorId: string) {
    return this.db.lead.findFirst({ where: { orgId: card.orgId, visitorId, deletedAt: null }, orderBy: { createdAt: 'desc' }, select: { id: true, name: true } });
  }

  /** How they came to the card on this visit, when its address or a chip says. */
  private async how(card: Card, visitorId: string, now: Date): Promise<string | null> {
    const view = await this.db.event.findFirst({
      where: { cardId: card.id, visitorId, type: 'VIEW', createdAt: { gte: new Date(now.getTime() - VISIT_MS) } },
      orderBy: { createdAt: 'desc' },
      select: { metadata: true, createdAt: true },
    });
    const via = (view?.metadata as { via?: unknown } | null)?.via;
    return CARD_VIAS.find((v) => v === via) ?? (view ? this.tapped(card, visitorId, view.createdAt) : null);
  }

  private async tapped(card: Card, visitorId: string, at: Date): Promise<'tap' | null> {
    const tap = await this.db.event.findFirst({
      where: { cardId: card.id, visitorId, type: 'NFC_SCAN', createdAt: { gte: new Date(at.getTime() - TAP_MS) } },
      select: { id: true },
    });
    return tap ? 'tap' : null;
  }
}
