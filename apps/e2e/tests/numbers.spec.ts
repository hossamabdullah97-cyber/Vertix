import { execFileSync } from 'node:child_process';
import type { Browser, Page } from '@playwright/test';
import { API, call, closeAccount, expect, newAccount, publishedCard, signIn, test, WEB, type Account } from './support';

const DB = (process.env.DATABASE_URL ?? 'postgresql://vertex:vertex@localhost:5432/vertex_connect').split('?')[0]!;
const sql = (q: string) => execFileSync('psql', [DB, '-At', '-c', q]).toString().trim();
type Did = 'VIEW' | 'SAVE' | 'CLICK' | 'NFC_SCAN' | 'LEFT';
interface Numbers {
  keys: string[];
  now: { people: Record<Did, number>; times: Record<Did, number>; reached: number; leads: number };
  daily: { people: Record<Did, number[]> };
}
const numbersOf = async (a: Account, days = 7) => (await a.api<Numbers>(`/analytics/numbers?days=${days}&tz=Africa/Cairo`)).data;
const visitor = (browser: Browser) => browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
/** Opens the card and waits for the API to have answered for the look. */
async function open(p: Page, slug: string, query = '') {
  const counted = p.waitForResponse((r) => r.url().endsWith('/api/track') && r.request().method() === 'POST');
  await p.goto(`${WEB}/c/${slug}${query}`);
  await counted;
}

test('the numbers say what happened: people once, however often they come', async ({ page, browser, account }) => {
  test.setTimeout(120_000);
  const card = await publishedCard(account, 'Hana Numbers');

  // One person opens the card three times and saves it three times.
  const one = await visitor(browser);
  const p = await one.newPage();
  for (let i = 0; i < 3; i++) await open(p, card.slug);
  for (let i = 0; i < 3; i++) {
    const file = p.waitForEvent('download');
    const saved = p.waitForResponse((r) => r.url().endsWith('/api/track'));
    await p.getByRole('link', { name: 'Save contact' }).click();
    await Promise.all([file, saved]);
  }
  // Their id comes from the server, for a year: written by the page, Safari would drop it in a week.
  const id = (await one.cookies(WEB)).find((c) => c.name === 'vertex_visitor')!;
  expect(id.expires).toBeGreaterThan(Date.now() / 1000 + 300 * 86_400);
  let n = await numbersOf(account);
  expect(n.now.people).toMatchObject({ VIEW: 1, SAVE: 1 });
  expect(n.now.times).toMatchObject({ VIEW: 1, SAVE: 1 });

  // They were here three days ago too: one person, two visits, a mark on each day.
  sql(`UPDATE events SET "createdAt" = "createdAt" - interval '3 days' WHERE "cardId" = '${card.id}' AND type = 'VIEW'`);
  await open(p, card.slug);
  // They leave their details twice, the number written two ways, then ask for a quote.
  const send = (body: object) => call('/leads/capture', { body: { slug: card.slug, name: 'Laila Once', visitorId: id.value, ...body } });
  await send({ phone: '01001234567' });
  await send({ phone: '+20 100 123 4567' });
  await send({ phone: '01001234567', intent: 'QUOTE', note: 'Forty chairs' });
  // A colleague's paper card typed in is a lead, but nobody left it on the card.
  await account.api('/leads', { body: { name: 'By Hand', phone: '01220000000' } });
  n = await numbersOf(account);
  expect(n.now).toMatchObject({ people: { VIEW: 1, SAVE: 1, LEFT: 1 }, times: { VIEW: 2 }, reached: 1, leads: 2 });
  expect(n.daily.people.VIEW).toEqual([0, 0, 0, 1, 0, 0, 1]);
  const leads = (await account.api<{ name: string; source: string }[]>('/leads')).data;
  expect(leads.filter((l) => l.name === 'Laila Once')).toHaveLength(1);
  // What they asked for on the second send is on the lead they already were.
  expect(sql(`SELECT count(*) FROM lead_activities a JOIN leads l ON l.id = a."leadId" WHERE l."cardId" = '${card.id}' AND a.metadata->>'note' = 'Forty chairs'`)).toBe('1');

  // The owner, on a browser nobody is signed in on: a visitor, as far as anyone can tell…
  const own = await browser.newContext();
  const mine = await own.newPage();
  await open(mine, card.slug);
  expect((await numbersOf(account)).now.people.VIEW).toBe(2);
  // …until they sign in on it: then it was them all along.
  const claimed = mine.waitForResponse((r) => r.url().endsWith('/track/device'));
  await signIn(mine, account);
  await claimed;
  expect((await numbersOf(account)).now.people.VIEW).toBe(1);
  await own.close();

  // Opened from the app to have a look: marked as theirs, and out of the address so a copied link counts.
  const look = await visitor(browser);
  const q = await look.newPage();
  let sent = 0;
  q.on('request', (r) => (sent += r.url().endsWith('/api/track') ? 1 : 0));
  await q.goto(`${WEB}/c/${card.slug}?own=1`);
  await expect(q).toHaveURL(`${WEB}/c/${card.slug}`);
  await q.waitForLoadState('networkidle');
  expect(sent).toBe(0);
  await look.close();

  // The pages say the same.
  await signIn(page, account);
  await expect(page.getByText('1 person opened your card')).toBeVisible();
  await page.goto('/analytics?view=overview');
  await page.getByRole('radio', { name: '7 days' }).click();
  const box = page.getByTestId('stats-days');
  await expect(box.getByRole('heading')).toHaveText(/^1\s/);
  await expect(box).toContainText('in 2 visits');
  await expect(box).toContainText('once in the total');
  await one.close();
});

test('what a visitor does without a signal is counted when it happened, once', async ({ browser, account }) => {
  const card = await publishedCard(account, 'Omar Nosignal');
  const context = await visitor(browser);
  const p = await context.newPage();
  // The API cannot be reached: the look is kept on the phone.
  await p.route('**/api/track', (r) => r.abort());
  await p.goto(`${WEB}/c/${card.slug}`);
  const kept = () => p.evaluate(() => JSON.parse(localStorage.getItem('vertex_unsent') ?? '[]') as { at: number }[]);
  await expect.poll(async () => (await kept()).length).toBe(1);
  // That was yesterday; today there is a signal.
  await p.evaluate(() => localStorage.setItem('vertex_unsent', JSON.stringify((JSON.parse(localStorage.getItem('vertex_unsent')!) as { at: number }[]).map((k) => ({ ...k, at: k.at - 86_400_000 })))));
  await p.unroute('**/api/track');
  await open(p, card.slug);
  await expect.poll(async () => (await numbersOf(account)).daily.people.VIEW.slice(-2)).toEqual([1, 1]);
  const n = await numbersOf(account);
  expect([n.now.people.VIEW, n.now.times.VIEW]).toEqual([1, 2]);
  expect(await kept()).toEqual([]);
  await context.close();
});

test('two of the same in one instant are one: a look, a tap, a lead', async ({ account }) => {
  const card = await publishedCard(account, 'Sara Atonce');
  const uid = Array.from({ length: 7 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0').toUpperCase()).join(':');
  const tag = `nt${uid.replace(/:/g, '')}`;
  sql(`INSERT INTO nfc_tags (id, "orgId", "cardId", uid, status, "updatedAt") VALUES ('${tag}', '${account.orgId}', '${card.id}', '${uid}', 'ACTIVE', now())`);
  const visitorId = `at-once-${Date.now()}`;
  const five = <T>(go: () => Promise<T>) => Promise.all(Array.from({ length: 5 }, go));
  await five(() => call('/track', { body: { slug: card.slug, type: 'VIEW', visitorId } }));
  await five(() => fetch(`${API}/t/${encodeURIComponent(uid)}?v=${visitorId}`, { redirect: 'manual' }));
  await five(() => call('/leads/capture', { body: { slug: card.slug, name: 'Sara', phone: '01009990000', visitorId } }));
  // The phone is sent on its way before its tap is written down.
  await expect.poll(async () => (await numbersOf(account)).now.times.NFC_SCAN).toBe(1);
  const n = await numbersOf(account);
  expect(n.now).toMatchObject({ people: { VIEW: 1, NFC_SCAN: 1, LEFT: 1 }, times: { VIEW: 1, NFC_SCAN: 1, LEFT: 1 }, reached: 1, leads: 1 });
  expect(sql(`SELECT "activationCount", "repeatTaps" FROM nfc_tags WHERE id = '${tag}'`)).toBe('1|0');
});

test('a lead is credited to whoever brought them, and the team adds up to the whole', async ({ account }) => {
  const mate = await newAccount('Mona Mate');
  try {
    const user = mate.userId.replace(/[^a-z0-9]/gi, '');
    sql(`INSERT INTO memberships (id, "userId", "orgId", role, "updatedAt") VALUES ('nm${user}', '${user}', '${account.orgId}', 'EMPLOYEE', now())`);
    // A paper card a colleague scanned came through no card of anyone's: it is theirs.
    await call('/leads', { token: mate.token, orgId: account.orgId, body: { name: 'From Paper', phone: '01001112223' } });
    const lead = (await account.api<{ id: string; name: string }[]>('/leads')).data.find((l) => l.name === 'From Paper')!;
    sql(`UPDATE leads SET "assignedTo" = '${user}' WHERE id = '${lead.id.replace(/[^a-z0-9-]/gi, '')}'`);
    const team = (await account.api<{ user: { id: string }; leads: number }[]>('/analytics/members')).data;
    expect(team.find((m) => m.user.id === mate.userId)?.leads).toBe(1);
  } finally {
    await closeAccount(mate);
  }
});
