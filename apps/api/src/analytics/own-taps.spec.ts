import { AnalyticsService } from './analytics.service';

/** A card's own people opening it are not visitors, and their browser is remembered as theirs. */
function setup(insider: boolean, browserOf: string | null = null, again = false) {
  const db = {
    card: { findFirst: jest.fn(async () => ({ id: 'c1', orgId: 'o1', ownerId: insider ? 'u1' : 'someone' })) },
    membership: { findFirst: jest.fn(async () => (insider ? { id: 'm1' } : null)) },
    visitor: { upsert: jest.fn(async () => ({ id: 'vis1', userId: browserOf })) },
    // The turn, then the event unless it is there already.
    $executeRaw: jest.fn((q: unknown) => q),
    $transaction: jest.fn(async () => [1, again ? 0 : 1]),
    lead: { findMany: jest.fn(async () => []) },
  };
  const webhooks = { emit: jest.fn(async () => undefined) };
  const service = new AnalyticsService({ client: db } as never, webhooks as never);
  return { service, db, webhooks };
}

describe("a workspace's own people", () => {
  it('opening the card are not counted, and their browser is marked as theirs', async () => {
    const { service, db } = setup(true);
    await service.track('jane', 'VIEW', 'browser-123', { viewerId: 'u1' });
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(db.visitor.upsert).toHaveBeenCalledWith({ where: { anonymousId: 'browser-123' }, update: { userId: 'u1' }, create: { anonymousId: 'browser-123', userId: 'u1' } });
  });

  it('signed in elsewhere, are counted like anyone, and their browser is not marked', async () => {
    const { service, db } = setup(false);
    await service.track('jane', 'VIEW', 'browser-123', { viewerId: 'u1' });
    expect(db.$transaction).toHaveBeenCalled();
    for (const [arg] of db.visitor.upsert.mock.calls as unknown as [{ update: Record<string, unknown> }][]) expect(arg.update.userId).toBeUndefined();
  });

  it('on a browser of theirs they have signed out of, are still not counted', async () => {
    const { service, db } = setup(true, 'u1');
    await service.track('jane', 'VIEW', 'browser-123', {});
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe('what is one act', () => {
  it('a program opening the card is nobody', async () => {
    const { service, db } = setup(false);
    await service.track('jane', 'VIEW', 'browser-123', { userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1)' });
    expect(db.visitor.upsert).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('the same act again within the visit is not another', async () => {
    const { service, webhooks } = setup(false, null, true);
    await service.track('jane', 'SAVE', 'browser-123', {});
    expect(webhooks.emit).not.toHaveBeenCalled();
  });

  it('one sent late is recorded when it happened, a week back at most', async () => {
    const { service, db } = setup(false);
    await service.track('jane', 'SAVE', 'browser-123', { ago: 3 * 3_600_000 });
    await service.track('jane', 'SAVE', 'browser-123', { ago: 90 * 86_400_000 });
    const inserts = (db.$executeRaw.mock.calls as unknown as [{ sql: string; values: unknown[] }][]).map(([q]) => q).filter((q) => q.sql.includes('INSERT'));
    // When it happened is the first date it is given.
    const at = inserts.map((q) => Math.round((Date.now() - (q.values.find((v) => v instanceof Date) as Date).getTime()) / 3_600_000));
    expect(at).toEqual([3, 168]);
  });
});
