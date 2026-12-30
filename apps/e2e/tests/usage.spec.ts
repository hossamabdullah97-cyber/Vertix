import { execFileSync } from 'node:child_process';
import { PASSWORD, call, closeAccount, expect, newAccount, publishedCard, signIn, test } from './support';

const DB = (process.env.DATABASE_URL ?? 'postgresql://vertex:vertex@localhost:5432/vertex_connect').split('?')[0]!;
const sql = (q: string) => execFileSync('psql', [DB, '-At', '-c', q]).toString().trim();

test('using the app is counted per day and feature, and the admin console shows it', async ({ page, account }) => {
  // Using the app: one row a day for any use, and one per part used.
  await account.api('/leads');
  await account.api('/leads');
  await account.api('/cards');
  const id = account.userId.replace(/[^a-z0-9]/gi, '');
  await expect.poll(() => sql(`SELECT string_agg(feature, ',' ORDER BY feature) FROM activity_days WHERE "userId" = '${id}'`)).toBe('_,cards,leads,on:web');

  expect((await account.api('/admin/usage')).status).toBe(403);
  const admin = await newAccount('E2E Usage Admin');
  try {
    sql(`UPDATE users SET "isSuperAdmin" = true WHERE id = '${admin.userId.replace(/[^a-z0-9]/gi, '')}'`);
    const token = (await call<{ accessToken: string }>('/auth/login', { body: { email: admin.email, password: PASSWORD } })).data.accessToken;
    const v = (await call<any>('/admin/usage?range=90', { token, orgId: admin.orgId })).data;
    expect(v.range).toBe(90);
    expect(v.daily).toHaveLength(90);
    expect(v.tiles.dau).toBeGreaterThanOrEqual(1);
    expect(v.adoption.find((a: { feature: string }) => a.feature === 'leads').users).toBeGreaterThanOrEqual(1);
    expect(v.retention).toHaveLength(8);
    expect(v.retention.at(-1).size).toBeGreaterThanOrEqual(2);

    await signIn(page, admin);
    await page.goto('/admin?tab=usage');
    await expect(page.getByTestId('usage-tiles')).toContainText('Active today');
    await expect(page.getByTestId('usage-adoption')).toContainText('Leads and tasks');
    await expect(page.getByTestId('usage-retention').locator('tbody tr')).toHaveCount(8);
    await page.getByRole('radio', { name: '90 days' }).click();
    await expect(page.getByRole('radio', { name: '90 days' })).toHaveAttribute('aria-checked', 'true');
  } finally {
    await closeAccount(admin);
  }
});

test('the console shows how far new accounts get, and who stopped where', async ({ page, account }) => {
  const admin = await newAccount('E2E Journey Admin');
  const stuck = await newAccount('Salma Stopped');
  try {
    sql(`UPDATE users SET "isSuperAdmin" = true WHERE id = '${admin.userId.replace(/[^a-z0-9]/gi, '')}'`);
    const token = (await call<{ accessToken: string }>('/auth/login', { body: { email: admin.email, password: PASSWORD } })).data.accessToken;
    const at = async (step: string) => (await call<{ id: string; email: string }[]>(`/admin/usage/journey/stopped?step=${step}`, { token, orgId: admin.orgId })).data.map((p) => p.id);

    // Whoever only signed up stopped there; the platform's own people are not counted.
    expect(await at('signedUp')).toContain(stuck.userId);
    expect(await at('signedUp')).not.toContain(admin.userId);
    // A lead typed in by hand is not one the card brought.
    const card = await publishedCard(account, 'Hana Journey');
    await account.api('/leads', { body: { name: 'By Hand', phone: '01001112223', cardId: card.id } });
    expect(await at('published')).toContain(account.userId);
    // One a visitor left is, even with no visit recorded before it.
    expect((await call('/leads/capture', { body: { slug: card.slug, name: 'From Card', phone: '01005556667' } })).status).toBe(201);
    for (const step of ['signedUp', 'card', 'published', 'viewed']) expect(await at(step)).not.toContain(account.userId);
    const v = (await call<{ steps: { step: string; reached: number; stopped: number }[] }>('/admin/usage/journey?range=all', { token, orgId: admin.orgId })).data;
    expect(v.steps.map((s) => s.step)).toEqual(['signedUp', 'card', 'published', 'viewed', 'lead']);
    v.steps.slice(1).forEach((s, i) => expect(s.reached).toBe(v.steps[i]!.reached - v.steps[i]!.stopped));

    expect((await account.api('/admin/usage/journey')).status).toBe(403);
    expect((await account.api('/admin/usage/journey/stopped?step=signedUp')).status).toBe(403);
    expect((await call('/admin/usage/journey/stopped?step=nothing', { token, orgId: admin.orgId })).status).toBe(400);

    await signIn(page, admin);
    await page.goto('/admin');
    await expect(page.getByTestId('journey')).toContainText('From sign-up to a first client');
    await page.getByTestId('journey').getByRole('button', { name: /Signed up, no card yet/ }).click();
    await expect(page.getByTestId('journey-people')).toContainText(stuck.email);
  } finally {
    await closeAccount(stuck);
    await closeAccount(admin);
  }
});
