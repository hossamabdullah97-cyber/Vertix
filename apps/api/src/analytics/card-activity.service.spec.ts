import { CardActivityService } from './card-activity.service';

const CARD = { id: 'c1', orgId: 'o1', ownerId: 'owner' };
const NOW = new Date('2026-12-29T10:00:00Z');

function make({ wants = true, lead = null as { id: string; name: string } | null, said = null as { id: string; metadata?: unknown } | null, view = null as { metadata: unknown } | null, tap = false } = {}) {
  const db = {
    notification: { findFirst: jest.fn(async () => said), update: jest.fn(async (_: unknown) => ({})) },
    lead: { findFirst: jest.fn(async () => lead) },
    event: { findFirst: jest.fn(async (q: { where: { type: string } }) => (q.where.type === 'VIEW' ? view && { ...view, createdAt: NOW } : tap ? { id: 'e1' } : null)) },
  };
  const notifications = { notify: jest.fn(async (_: Record<string, unknown>) => undefined), wants: jest.fn(async () => wants) };
  return { db, notifications, service: new CardActivityService({ client: db } as never, notifications as never) };
}

describe('telling a card’s owner what people do with it', () => {
  it('someone saved their number, and how they came', async () => {
    const { service, notifications } = make({ view: { metadata: { via: 'qr' } } });
    await service.tell(CARD, 'v1', 'SAVE', undefined, NOW);
    expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ userId: 'owner', type: 'card.saved', category: 'CARD', pref: 'CARD_ACTIONS', metadata: { cardId: 'c1', visitorId: 'v1', via: 'qr' } }));
  });

  it('by name when they had left their details, and by the chip they tapped', async () => {
    const { service, notifications } = make({ lead: { id: 'l1', name: 'Mona' }, view: { metadata: null }, tap: true });
    await service.tell(CARD, 'v1', 'CLICK', { kind: 'link', type: 'WHATSAPP' }, NOW);
    expect(notifications.notify.mock.calls[0]![0].metadata).toEqual({ cardId: 'c1', visitorId: 'v1', leadId: 'l1', name: 'Mona', via: 'tap', action: 'WHATSAPP' });
  });

  it('once for the same visitor, and not for other buttons', async () => {
    const again = make({ said: { id: 'n1' } });
    await again.service.tell(CARD, 'v1', 'SAVE', undefined, NOW);
    expect(again.notifications.notify).not.toHaveBeenCalled();
    const other = make();
    await other.service.tell(CARD, 'v1', 'CLICK', { kind: 'link', type: 'INSTAGRAM' }, NOW);
    await other.service.tell(CARD, 'v1', 'SHARE', undefined, NOW);
    expect(other.notifications.notify).not.toHaveBeenCalled();
  });

  it('that it was opened only when they asked to hear it', async () => {
    const off = make({ wants: false });
    await off.service.tell(CARD, 'v1', 'VIEW', undefined, NOW);
    expect(off.notifications.notify).not.toHaveBeenCalled();
    const on = make();
    await on.service.tell(CARD, 'v1', 'VIEW', { via: 'video' }, NOW);
    expect(on.notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ type: 'card.opened', pref: 'CARD_OPENED', metadata: { cardId: 'c1', count: 1, via: 'video' } }));
  });

  it('counts openings close together in the one they have not read', async () => {
    const { service, db, notifications } = make({ said: { id: 'n1', metadata: { cardId: 'c1', count: 2, via: 'qr' } } });
    await service.tell(CARD, 'v3', 'VIEW', undefined, NOW);
    expect(notifications.notify).not.toHaveBeenCalled();
    // Three people did not all come by the first one's way.
    expect(db.notification.update).toHaveBeenCalledWith({ where: { id: 'n1' }, data: { metadata: { cardId: 'c1', count: 3 } } });
  });

  it('leaves a lead’s return to the notification of its own', async () => {
    const { service, notifications } = make({ lead: { id: 'l1', name: 'Mona' } });
    await service.tell(CARD, 'v1', 'VIEW', undefined, NOW);
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('never fails the visitor', async () => {
    const { service, db } = make();
    db.lead.findFirst.mockRejectedValue(new Error('down'));
    await expect(service.tell(CARD, 'v1', 'SAVE', undefined, NOW)).resolves.toBeUndefined();
  });
});
