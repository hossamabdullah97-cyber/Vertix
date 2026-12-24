import { ConfigService } from '@nestjs/config';
import { followUpPlanSchema } from '@vertex/shared';
import { DEFAULT_PLAN } from './default-plan';
import { morningAfter, nextTime } from './follow-up-times';
import { EMAILS_A_DAY, FollowUpsService } from './follow-ups.service';

/** The column itself, as Prisma names one to compare another with. */
const STEP = { name: 'step' };
const NOON = new Date('2026-12-27T10:00:00Z');
const tenant = { orgId: 'org1', userId: 'u1', role: 'OWNER' } as never;

type Over = { row?: Record<string, unknown>; lead?: Record<string, unknown>; autoEmail?: boolean; mailReady?: boolean; verified?: boolean; meeting?: boolean; sentToday?: number; claimed?: number; delivered?: boolean };
function setup(o: Over = {}) {
  const row = {
    id: 'f1',
    orgId: 'org1',
    leadId: 'L1',
    userId: 'u1',
    lang: 'en',
    steps: DEFAULT_PLAN.en.steps,
    step: 0,
    nextAt: new Date('2026-12-27T08:00:00Z'),
    status: 'ON',
    reason: null,
    notifiedStep: -1,
    startedAt: new Date('2026-12-26T09:00:00Z'),
    org: { name: 'Nile', kind: 'TEAM', settings: { followUp: { ...DEFAULT_PLAN.en, autoEmail: !!o.autoEmail } } },
    user: { name: 'Hossam', email: 'h@nile.co', emailVerified: o.verified === false ? null : NOON, ownedCards: [{ slug: 'hossam', orgId: 'org1', vcardData: {} }] },
    lead: { id: 'L1', name: 'Omar <b>Adel', company: 'Delta', phone: '+201001234567', email: 'omar@delta.co', photoUrl: null, metAt: null, deletedAt: null, mailOffAt: null, stage: null, card: null, ...o.lead },
    ...o.row,
  };
  const db = {
    followUp: { fields: { step: STEP }, findMany: jest.fn(async (_: { where?: Record<string, unknown> }) => [row]), findFirst: jest.fn(async () => row), findUnique: jest.fn(async () => ({ leadId: 'L1' })), updateMany: jest.fn(async (_: { data: Record<string, unknown> }) => ({ count: o.claimed ?? 1 })), upsert: jest.fn(async (_: { create: Record<string, unknown> }) => row) },
    lead: { findFirst: jest.fn(async () => ({ id: 'L1', phone: row.lead.phone, email: row.lead.email })), updateMany: jest.fn(async () => ({ count: 1 })) },
    leadActivity: { create: jest.fn(async (_: { data: Record<string, unknown> }) => ({})), findFirst: jest.fn(async () => (o.meeting ? { id: 'a1' } : null)), count: jest.fn(async () => o.sentToday ?? 0) },
    organization: { findUnique: jest.fn(async () => ({ settings: { other: 1 } })), update: jest.fn(async (_: { data: unknown }) => ({})) },
  };
  const mail = { ready: !!o.mailReady, send: jest.fn(async (_: { html: string; headers: Record<string, string>; subject: string; replyTo: string }) => o.delivered ?? true) };
  const notifications = { notify: jest.fn(async (_: unknown) => {}) };
  const service = new FollowUpsService({ client: db } as never, notifications as never, mail as never, new ConfigService({ JWT_SECRET: 's', APP_PUBLIC_URL: 'https://app.test' }));
  const moves = () => db.followUp.updateMany.mock.calls.map(([x]) => x.data);
  return { service, db, mail, notifications, moves };
}

describe('when a follow-up comes', () => {
  it('is ten in the morning, on the clocks of the workspace', () => {
    const met = new Date('2026-12-24T19:30:00Z');
    expect(morningAfter(met, 1, 'Africa/Cairo').toISOString()).toBe('2026-12-25T08:00:00.000Z');
    expect(morningAfter(new Date('2026-07-01T09:00:00Z'), 1, 'Africa/Cairo').toISOString()).toBe('2026-07-02T07:00:00.000Z');
    expect(morningAfter(met, 1, 'Asia/Tokyo').toISOString()).toBe('2026-12-26T01:00:00.000Z');
    expect(morningAfter(met, 1, 'America/Los_Angeles').toISOString()).toBe('2026-12-25T18:00:00.000Z');
  });
  it('keeps to the plan, and never the same day as the one before it', () => {
    const start = new Date('2026-12-20T09:00:00Z');
    expect(nextTime(start, 7, new Date('2026-12-21T09:00:00Z'), 'Africa/Cairo').toISOString()).toBe('2026-12-27T08:00:00.000Z');
    expect(nextTime(start, 3, new Date('2026-12-26T09:00:00Z'), 'Africa/Cairo').toISOString()).toBe('2026-12-27T08:00:00.000Z');
  });
});

describe('FollowUpsService', () => {
  it('starts with the plan as it is, tomorrow morning, and says what comes next', async () => {
    const { service, db } = setup();
    const item = await service.start(tenant, 'L1', 'en', new Date('2026-12-26T09:00:00Z'));
    expect(db.followUp.upsert.mock.calls[0]![0].create).toMatchObject({ leadId: 'L1', userId: 'u1', step: 0, status: 'ON', nextAt: new Date('2026-12-27T08:00:00Z') });
    expect(item).toMatchObject({ status: 'ON', step: 0, total: 3, auto: false, message: expect.stringContaining('Hi Omar, this is Hossam') });
    expect(item.message).toContain('https://app.test/c/hossam');
  });

  it('refuses someone with no number and no address', async () => {
    const { service } = setup({ lead: { phone: null, email: null } });
    await expect(service.start(tenant, 'L1', 'en')).rejects.toMatchObject({ status: 400 });
  });

  it('tells the owner once that a message is due, and waits for them', async () => {
    const one = setup();
    await expect(one.service.sweep(NOON)).resolves.toEqual({ sent: 0, told: 1 });
    expect(one.notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u1', type: 'lead.follow_up_due', metadata: expect.objectContaining({ leadId: 'L1', step: 1, total: 3 }) }));
    expect(one.mail.send).not.toHaveBeenCalled();
    // The database leaves out those told already, however many they are.
    expect(one.db.followUp.findMany.mock.calls[0]![0].where).toMatchObject({ status: 'ON', nextAt: { lte: NOON }, notifiedStep: { lt: STEP } });
    const elsewhere = setup({ claimed: 0 });
    await expect(elsewhere.service.sweep(NOON)).resolves.toEqual({ sent: 0, told: 0 });
  });

  it('says nothing at night', async () => {
    const { service, db } = setup();
    await expect(service.sweep(new Date('2026-12-27T21:00:00Z'))).resolves.toEqual({ sent: 0, told: 0 });
    expect(db.followUp.findMany).not.toHaveBeenCalled();
  });

  it('emails by itself where that was chosen, in the owner’s name, with a way out, and goes on to the next', async () => {
    const { service, mail, db, moves, notifications } = setup({ autoEmail: true, mailReady: true });
    await expect(service.sweep(NOON)).resolves.toEqual({ sent: 1, told: 0 });
    const sent = mail.send.mock.calls[0]![0];
    expect(sent).toMatchObject({ to: 'omar@delta.co', fromName: 'Hossam', replyTo: 'h@nile.co', subject: 'Following up, from Hossam' });
    expect(sent.headers['List-Unsubscribe']).toMatch(/^<https:\/\/app\.test\/unsubscribe\?f=f1&t=[\w-]{32}>$/);
    expect(sent.html).toContain('href="https://app.test/c/hossam"');
    expect(sent.html).not.toContain('<b>');
    expect(db.leadActivity.create.mock.calls[0]![0].data).toMatchObject({ type: 'EMAIL', metadata: { auto: true, followUp: 1 } });
    expect(moves()).toContainEqual({ step: 1, nextAt: new Date('2026-12-29T08:00:00Z') });
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it.each([
    ['the server cannot send', { autoEmail: true }],
    ['it was not chosen', { mailReady: true }],
    ['they asked for no more', { autoEmail: true, mailReady: true, lead: { mailOffAt: NOON } }],
    ['the owner’s own address is not confirmed', { autoEmail: true, mailReady: true, verified: false }],
    ['the day’s share is used up', { autoEmail: true, mailReady: true, sentToday: EMAILS_A_DAY }],
    ['the email did not go', { autoEmail: true, mailReady: true, delivered: false }],
  ] as [string, Over][])('leaves it to the owner when %s', async (_, o) => {
    const { service, db } = setup(o);
    await expect(service.sweep(NOON)).resolves.toEqual({ sent: 0, told: 1 });
    expect(db.leadActivity.create).not.toHaveBeenCalled();
  });

  it.each([
    ['won', { lead: { stage: { isWon: true } } }],
    ['meeting', { meeting: true }],
    ['manual', { lead: { deletedAt: NOON } }],
  ] as [string, Over][])('ends by itself: %s', async (reason, o) => {
    const { service, moves, notifications } = setup({ ...o, autoEmail: true, mailReady: true });
    await expect(service.sweep(NOON)).resolves.toEqual({ sent: 0, told: 0 });
    expect(moves()).toEqual([{ status: 'STOPPED', reason, nextAt: null }]);
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('counts a message the owner sent once, and is done after the last', async () => {
    const { service, db, moves } = setup({ row: { step: 2 } });
    await service.sent(tenant, 'L1', { step: 2, channel: 'WHATSAPP', note: 'Hi' }, NOON);
    expect(moves()).toEqual([{ step: 3, status: 'DONE', nextAt: null }]);
    expect(db.leadActivity.create.mock.calls[0]![0].data).toMatchObject({ type: 'WHATSAPP', metadata: { note: 'Hi', by: 'u1', followUp: 3 } });
    const again = setup({ row: { step: 1 } });
    await again.service.sent(tenant, 'L1', { step: 0, channel: 'WHATSAPP' }, NOON);
    expect(again.db.leadActivity.create).not.toHaveBeenCalled();
  });

  it('keeps the rest of the workspace’s settings when the plan is saved', async () => {
    const { service, db } = setup();
    await service.savePlan(tenant, DEFAULT_PLAN.ar);
    expect(db.organization.update.mock.calls[0]![0].data).toEqual({ settings: { other: 1, followUp: DEFAULT_PLAN.ar } });
  });

  it('stops the emails from the link in one, and only from that link', async () => {
    const { service, db, moves } = setup();
    const token = new URL(service.optOutUrl('f1')).searchParams.get('t')!;
    await expect(service.optOut('f2', token)).rejects.toMatchObject({ status: 400 });
    expect(db.lead.updateMany).not.toHaveBeenCalled();
    await service.optOut('f1', token, NOON);
    expect(db.lead.updateMany).toHaveBeenCalledWith({ where: { id: 'L1', mailOffAt: null }, data: { mailOffAt: NOON } });
    expect(moves()).toEqual([{ status: 'STOPPED', reason: 'optout', nextAt: null }]);
  });

  it('takes a plan only in order, and of a few messages', () => {
    const step = (days: number) => ({ days, body: 'x' });
    expect(followUpPlanSchema.safeParse({ autoEmail: false, steps: [step(1), step(3)] }).success).toBe(true);
    expect(followUpPlanSchema.safeParse({ autoEmail: false, steps: [step(3), step(3)] }).success).toBe(false);
    expect(followUpPlanSchema.safeParse({ autoEmail: false, steps: [] }).success).toBe(false);
    expect(followUpPlanSchema.safeParse(DEFAULT_PLAN.ar).success && followUpPlanSchema.safeParse(DEFAULT_PLAN.en).success).toBe(true);
  });
});
