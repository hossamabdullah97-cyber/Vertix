import { AppsService } from './apps.service';

const OPEN = { id: '6f1b1c1e-0000-4000-8000-000000000001', platform: 'android' as const, model: 'SM-A546E', os: '14', version: '1.0.0', updateAt: '2026-12-29T09:00:00.000Z' };

function setup(control: Record<string, unknown> | null = null) {
  const db = {
    appInstall: { upsert: jest.fn(async () => ({})), count: jest.fn(async () => 0) },
    appControl: { findUnique: jest.fn(async () => control), upsert: jest.fn(async (_: { update: Record<string, unknown> }) => ({})) },
    appLinkDay: { upsert: jest.fn(async () => ({})) },
    notification: { createMany: jest.fn(async (_: { data: { userId: string; title: string; metadata: Record<string, unknown> }[] }) => ({})) },
    appPushToken: { count: jest.fn(async () => 2) },
    $queryRaw: jest.fn(async () => [{ id: 'u1' }, { id: 'u2' }]),
    authSession: { findUnique: jest.fn(async () => ({ userId: 'u1', userAgent: 'VertexConnectApp/1.0 (Linux; Android 34; Mobile)' }) as { userId: string; userAgent: string } | null) },
  };
  const sessions = { revoke: jest.fn(async () => ({ ok: true })) };
  const push = { sendAll: jest.fn(async () => 2) };
  return { db, sessions, push, service: new AppsService({ client: db } as never, sessions as never, push as never) };
}

describe('the app opening on a phone', () => {
  it('is noted with whose it is, and told nothing when nothing is set', async () => {
    const { service, db } = setup();
    await expect(service.open(OPEN, { userId: 'u1', sessionId: 's1' })).resolves.toEqual({ minUpdateAt: null, maintenance: null, notice: null, off: [] });
    const [call] = db.appInstall.upsert.mock.calls as unknown as [[{ where: unknown; create: Record<string, unknown>; update: Record<string, unknown> }]];
    expect(call[0].where).toEqual({ id: OPEN.id });
    expect(call[0].create).toMatchObject({ platform: 'android', model: 'SM-A546E', userId: 'u1', sessionId: 's1', updateAt: new Date(OPEN.updateAt) });
  });

  it('keeps whose it was once signed out, without its sign-in', async () => {
    const { service, db } = setup();
    await service.open(OPEN, null);
    const update = (db.appInstall.upsert.mock.calls as unknown as [[{ update: Record<string, unknown> }]])[0][0].update;
    expect(update.sessionId).toBeNull();
    expect(update).not.toHaveProperty('userId');
  });

  it('is answered even when it could not be noted', async () => {
    const { service, db } = setup({ platform: 'android', minUpdateAt: null, maintenance: { en: 'Back at 5', ar: '' }, notice: null, off: [], link: null });
    db.appInstall.upsert.mockRejectedValueOnce(new Error('down'));
    await expect(service.open(OPEN, null)).resolves.toMatchObject({ maintenance: { en: 'Back at 5', ar: '' } });
  });

  it('is told only of parts it knows', async () => {
    const { service } = setup({ platform: 'android', minUpdateAt: new Date('2026-12-01'), maintenance: {}, notice: { id: 'n1', en: 'Hi', ar: 'أهلًا', url: null }, off: ['scan', 'gone'], link: null });
    await expect(service.rules('android')).resolves.toEqual({ minUpdateAt: '2026-12-01T00:00:00.000Z', maintenance: null, notice: { id: 'n1', en: 'Hi', ar: 'أهلًا', url: null }, off: ['scan'] });
  });
});

describe('running the app from the console', () => {
  it('changes only what was sent, and at once', async () => {
    const { service, db } = setup();
    await service.rules('ios');
    await service.set('ios', { off: ['chips'] }, 'admin');
    expect(db.appControl.upsert.mock.calls[0]![0].update).toEqual({ off: ['chips'] });
    await service.rules('ios');
    expect(db.appControl.findUnique).toHaveBeenCalledTimes(2);
    await expect(service.set('windows', {}, 'admin')).rejects.toThrow('No such app');
  });

  it('gives each notice an id of its own, so a new one is seen by whoever closed the last', async () => {
    const { service, db } = setup();
    await service.set('android', { notice: { en: 'One', ar: '', url: null } }, 'admin');
    await service.set('android', { notice: { en: 'One', ar: '', url: null } }, 'admin');
    const ids = db.appControl.upsert.mock.calls.map((c) => (c[0].update.notice as { id: string }).id);
    expect(ids[0]).toBeTruthy();
    expect(ids[0]).not.toBe(ids[1]);
  });

  it('signs out a phone, and nothing that is not one', async () => {
    const { service, db, sessions } = setup();
    await service.signOut('s1', 'admin');
    expect(sessions.revoke).toHaveBeenCalledWith('u1', 's1');
    db.authSession.findUnique.mockResolvedValueOnce({ userId: 'u1', userAgent: 'Mozilla/5.0 Chrome/129' });
    await expect(service.signOut('s2', 'admin')).rejects.toThrow('Device not found');
  });

  it('tells everyone with the app something, under the bell and on the phones within reach', async () => {
    const { service, db, push } = setup();
    await expect(service.news({ to: ['android', 'android'], title: { en: '', ar: 'جديد' }, body: { en: '', ar: '' }, page: 'cards' }, 'admin')).resolves.toEqual({ people: 2, phones: 2 });
    const rows = db.notification.createMany.mock.calls[0]![0].data;
    expect(rows.map((r) => r.userId)).toEqual(['u1', 'u2']);
    expect(rows[0]).toMatchObject({ type: 'platform.news', category: 'SYSTEM', title: 'جديد', metadata: { titleAr: 'جديد', page: 'cards' } });
    expect(push.sendAll).toHaveBeenCalledWith(['u1', 'u2'], ['android'], expect.objectContaining({ type: 'platform.news' }));
  });

  it('counts the download link only when a person opened it', async () => {
    const { service, db } = setup({ platform: 'android', minUpdateAt: null, maintenance: null, notice: null, off: [], link: 'https://x.test/a.apk' });
    await expect(service.link('desktop', false)).resolves.toEqual({ url: 'https://x.test/a.apk' });
    expect(db.appLinkDay.upsert).not.toHaveBeenCalled();
    await service.link('android', true);
    expect(db.appLinkDay.upsert).toHaveBeenCalledTimes(1);
  });
});
