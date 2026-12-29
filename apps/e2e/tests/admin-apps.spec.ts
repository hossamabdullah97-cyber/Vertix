import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { API, PASSWORD, WEB, call, closeAccount, expect, newAccount, signIn, test } from './support';

const DB = (process.env.DATABASE_URL ?? 'postgresql://vertex:vertex@localhost:5432/vertex_connect').split('?')[0]!;
const sql = (q: string) => execFileSync('psql', [DB, '-At', '-c', q]).toString().trim();
const clean = (id: string) => id.replace(/[^a-z0-9]/gi, '');
const PHONE_UA = 'VertexConnectApp/1.0 (iPhone; iOS 18.1; Mobile)';

/**
 * The iPhone app, as a phone would speak: no page of ours is one. Its rules
 * hold for everyone at once, so this file is the only one that sets them.
 */
test('the console sees the app’s phones, tells them what holds, and signs a lost one out', async ({ page, account }) => {
  const signedIn = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': PHONE_UA }, body: JSON.stringify({ email: account.email, password: PASSWORD }) });
  const { accessToken } = (await signedIn.json()) as { accessToken: string };
  const id = randomUUID();
  const open = async (token?: string) => {
    const res = await fetch(`${API}/app/open`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ id, platform: 'ios', model: 'iPhone 15', os: '18.1', version: '1.0.0', updateAt: '2026-12-20T10:00:00.000Z', lang: 'ar' }),
    });
    expect(res.status).toBe(200);
    return (await res.json()) as { minUpdateAt: string | null; maintenance: unknown; notice: { ar: string } | null; off: string[] };
  };
  await open(accessToken);
  expect((await account.api('/admin/apps')).status).toBe(403);

  const admin = await newAccount('E2E Apps Admin');
  try {
    sql(`UPDATE users SET "isSuperAdmin" = true WHERE id = '${clean(admin.userId)}'`);
    await signIn(page, admin);
    await page.goto('/admin?tab=apps');
    await page.getByTestId('app-ios').click();
    await expect(page.getByTestId('app-ios')).toBeChecked();
    const phones = page.getByTestId('app-devices');
    await phones.getByRole('searchbox').fill(account.email);
    await expect(phones.locator('tbody tr')).toHaveCount(1);
    await expect(phones).toContainText('iPhone 15 · iOS 18.1');

    // A part off, a notice, and the oldest version allowed: said to the phone at its next opening.
    const run = page.getByTestId('app-controls');
    await page.getByTestId('app-parts').getByRole('switch', { name: 'NFC chips' }).click();
    await expect(page.getByTestId('app-parts').getByRole('switch', { name: 'NFC chips' })).toHaveAttribute('aria-checked', 'false');
    await run.getByRole('button', { name: 'Show it' }).click();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Show it' })).toBeDisabled();
    await page.getByLabel('In Arabic').fill('أهلًا');
    await page.getByRole('dialog').getByRole('button', { name: 'Show it' }).click();
    await expect(run).toContainText('Shown: “أهلًا”');
    await expect.poll(() => open(accessToken)).toMatchObject({ off: ['chips'], notice: { ar: 'أهلًا' }, maintenance: null, minUpdateAt: null });
    await run.getByRole('button', { name: 'Take it down' }).click();
    await expect(run.getByRole('button', { name: 'Show it' })).toBeVisible();

    // The download link, for this kind of phone alone.
    const lead = async (ua: string) => (await fetch(`${WEB}/get-app`, { redirect: 'manual', headers: { 'user-agent': ua } })).headers.get('location');
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Mobile/15E148';
    await run.getByLabel('Address').fill('https://apps.example.com/vertex');
    await run.getByRole('button', { name: 'Save' }).click();
    await expect(run.getByRole('button', { name: 'Back to the usual' })).toBeVisible();
    expect(await lead(iphone)).toBe('https://apps.example.com/vertex');
    expect(await lead('Mozilla/5.0 (Linux; Android 14) Mobile')).toMatch(/\.apk$/);

    // A notification to everyone with it: under the bell, in the reader's language.
    await page.getByTestId('app-news').getByRole('button', { name: 'Write one' }).click();
    const news = page.getByRole('dialog');
    await expect(news.getByRole('radio', { name: 'iPhone' })).toBeChecked();
    await news.getByLabel('Title (In Arabic)').fill('خلفية لمكالماتك');
    await news.getByLabel('Title (In English)').fill('A background for your calls');
    await news.getByLabel('Opens').selectOption('cards');
    await news.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByTestId('app-news')).toContainText('Sent. People: 1.');
    expect((await account.api('/notifications')).data[0]).toMatchObject({ type: 'platform.news', title: 'A background for your calls', metadata: { titleAr: 'خلفية لمكالماتك', page: 'cards' } });

    // Lost: signed out there, and known as such.
    await phones.getByRole('button', { name: 'Sign out' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Sign it out' }).click();
    await expect(phones.locator('tbody tr')).toContainText('Signed out');
    await expect.poll(async () => (await call('/auth/me', { token: accessToken })).status, { timeout: 20_000 }).toBe(401);
  } finally {
    sql(`DELETE FROM app_controls WHERE platform = 'ios'`);
    sql(`DELETE FROM app_installs WHERE id = '${id}'`);
    await closeAccount(admin);
  }
});
