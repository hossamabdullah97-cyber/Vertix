import { GatewayService } from './gateway.service';

/** A gateway over an in-memory stand-in for the few queries it makes. */
function setup(
  opts: { tag?: Record<string, unknown> | null; card?: Record<string, unknown> | null; recent?: boolean; before?: boolean; userId?: string; insider?: boolean; issued?: string } = {},
) {
  const tag = opts.tag === undefined ? { id: 'tag1', orgId: 'org1', uid: '04:A1:B2:C3', status: 'ACTIVE', cardId: 'card1' } : opts.tag;
  const card = opts.card === undefined ? { id: 'card1', slug: 'jane', actions: [] } : opts.card;
  const db = {
    nfcTag: { findFirst: jest.fn().mockResolvedValue(tag) },
    nfcChip: { findUnique: jest.fn().mockResolvedValue(opts.issued ? { status: opts.issued } : null) },
    card: { findFirst: jest.fn().mockResolvedValue(card) },
    visitor: { upsert: jest.fn().mockResolvedValue({}), findFirst: jest.fn().mockResolvedValue({ id: 'vis1', userId: opts.userId ?? null }) },
    membership: { findFirst: jest.fn().mockResolvedValue(opts.insider ? { id: 'm1' } : null) },
    // What the database makes of the tap: nothing when it was moments ago, else whether they had been before.
    $executeRaw: jest.fn((q: unknown) => q),
    $queryRaw: jest.fn((q: { sql: string; values: unknown[] }) => q),
    $transaction: jest.fn().mockResolvedValue([1, opts.recent ? [] : [{ repeat: !!opts.before }]]),
  };
  const webhooks = { emit: jest.fn().mockResolvedValue(undefined) };
  const config = { get: (_k: string, d: string) => (_k === 'APP_PUBLIC_URL' ? 'https://web.test' : d) };
  const gateway = new GatewayService({ client: db } as never, config as never, webhooks as never);
  /** The answer, once the tap behind it is written down too. */
  const tap = async (uid: string, as: Parameters<GatewayService['resolve']>[1]) => {
    const r = await gateway.resolve(uid, as);
    await gateway.settled();
    return r;
  };
  return { gateway: { resolve: tap }, raw: gateway, db, webhooks };
}

const ctx = { visitorId: 'v-1', ip: '1.2.3.4', userAgent: 'phone', apiBaseUrl: 'https://api.test/api' };

describe('GatewayService', () => {
  it('finds a chip however its serial is spelled in the URL', async () => {
    const { gateway, db } = setup();
    const r = await gateway.resolve('04a1b2c3', ctx);
    // Only a chip of a workspace that has not been deleted.
    expect(db.nfcTag.findFirst).toHaveBeenCalledWith({ where: { uid: '04:A1:B2:C3', org: { deletedAt: null } } });
    expect(r.state).toBe('ok');
    expect(r.redirectUrl).toBe('https://web.test/c/jane?t=04%3AA1%3AB2%3AC3');
  });

  it('sends an unknown chip to a page that says so instead of failing', async () => {
    const { gateway, db } = setup({ tag: null });
    const r = await gateway.resolve('04A1B2C3', ctx);
    expect(r.state).toBe('unknown');
    expect(r.redirectUrl).toBe('https://web.test/tap/04%3AA1%3AB2%3AC3?s=unknown');
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('tells whoever holds a chip nobody added yet how to link it, and calls a blocked one unknown', async () => {
    const fresh = setup({ tag: null, issued: 'AVAILABLE' });
    const r = await fresh.gateway.resolve('04A1B2C3', ctx);
    expect(r).toMatchObject({ state: 'new', redirectUrl: 'https://web.test/tap/04%3AA1%3AB2%3AC3?s=new' });
    expect(fresh.db.$transaction).not.toHaveBeenCalled();
    expect((await setup({ tag: null, issued: 'BLOCKED' }).gateway.resolve('04A1B2C3', ctx)).state).toBe('unknown');
  });

  it('sends a turned-off chip to that page, uncounted', async () => {
    const { gateway, db } = setup({ tag: { id: 'tag1', orgId: 'org1', status: 'DISABLED', cardId: 'card1' } });
    const r = await gateway.resolve('04A1B2C3', ctx);
    expect(r.state).toBe('disabled');
    expect(r.redirectUrl).toContain('/tap/');
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('sends a chip with no card to the link-it page, and counts the tap', async () => {
    const { gateway, db } = setup({ card: null });
    const r = await gateway.resolve('04A1B2C3', ctx);
    expect(r.state).toBe('unassigned');
    expect(r.redirectUrl).toBe('https://web.test/tap/04%3AA1%3AB2%3AC3?s=unassigned');
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });

  it('counts a tap and tells integrations', async () => {
    const { gateway, db, webhooks } = setup();
    await gateway.resolve('04A1B2C3', ctx);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(webhooks.emit).toHaveBeenCalledWith('org1', 'nfc.tapped', expect.objectContaining({ tagUid: '04:A1:B2:C3' }));
  });

  it('does not count the same phone tapping again moments later', async () => {
    const { gateway, db, webhooks } = setup({ recent: true });
    const r = await gateway.resolve('04A1B2C3', ctx);
    expect(r.redirectUrl).toContain('/c/jane');
    expect(webhooks.emit).not.toHaveBeenCalled();
    // The phone sent its visitor id: that is who it is, not the Wi-Fi it is on.
    const q = db.$queryRaw.mock.calls[0]![0];
    expect(q.sql).not.toContain("device->>'ip'");
    expect(q.values).toContain('vis1');
  });

  it('takes the address and browser for who it is when the phone sends no id', async () => {
    const { gateway, db } = setup({ recent: true });
    await gateway.resolve('04A1B2C3', { ...ctx, visitorId: undefined });
    const q = db.$queryRaw.mock.calls[0]![0];
    expect(q.sql).toContain("device->>'ip'");
    expect(q.values).toEqual(expect.arrayContaining(['1.2.3.4', 'phone']));
  });

  it('counts a first tap as a person reached', async () => {
    const { gateway, webhooks } = setup();
    await gateway.resolve('04A1B2C3', ctx);
    expect(webhooks.emit).toHaveBeenCalledWith('org1', 'nfc.tapped', expect.objectContaining({ repeat: false }));
  });

  it('counts a later tap by the same person as a repeat, not another person', async () => {
    const { gateway, webhooks } = setup({ before: true });
    await gateway.resolve('04A1B2C3', ctx);
    expect(webhooks.emit).toHaveBeenCalledWith('org1', 'nfc.tapped', expect.objectContaining({ repeat: true }));
  });

  it("does not count a tap from a browser the workspace's own people use", async () => {
    const { gateway, db, webhooks } = setup({ userId: 'owner1', insider: true });
    const r = await gateway.resolve('04A1B2C3', ctx);
    expect(r.redirectUrl).toContain('/c/jane');
    expect(db.membership.findFirst).toHaveBeenCalledWith({ where: { orgId: 'org1', userId: 'owner1', deletedAt: null }, select: { id: true } });
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(webhooks.emit).not.toHaveBeenCalled();
  });

  it('does not count a program following the address, or the app asking where a chip leads', async () => {
    for (const as of [{ ...ctx, userAgent: 'WhatsApp/2.24.1 A' }, { ...ctx, look: true }]) {
      const { gateway, db } = setup();
      expect((await gateway.resolve('04A1B2C3', as)).redirectUrl).toContain('/c/jane');
      expect(db.$transaction).not.toHaveBeenCalled();
    }
  });

  it('counts a tap from someone signed in elsewhere, who is not in this workspace', async () => {
    const { gateway, db } = setup({ userId: 'stranger', insider: false });
    await gateway.resolve('04A1B2C3', ctx);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });

  it('sends the phone on its way before the tap is written down, with the time it happened', async () => {
    const { raw, db } = setup();
    let wake!: () => void;
    db.visitor.upsert.mockReturnValue(new Promise((done) => (wake = () => done({}))));
    const before = Date.now();
    expect((await raw.resolve('04A1B2C3', ctx)).redirectUrl).toContain('/c/jane');
    const answered = Date.now();
    expect(db.$transaction).not.toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 30));
    wake();
    await raw.settled();
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    // Two of its times are the tap's own: when the event was, and when the chip was last tapped.
    const at = (db.$queryRaw.mock.calls[0]![0].values.filter((v) => v instanceof Date) as Date[]).map(Number);
    expect(at.filter((x) => x >= before && x <= answered)).toHaveLength(2);
  });
});
