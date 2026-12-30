import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { expect, signIn, test } from './support';

// A company's logo gives its cards their colours, and what it locks is the
// same on every card of the team, whatever each was set to.
test('a logo makes the company’s designs, and its look is kept on every card', async ({ page, account }) => {
  const db = (process.env.DATABASE_URL ?? 'postgresql://vertex:vertex@localhost:5432/vertex_connect').split('?')[0]!;
  execFileSync('psql', [db, '-c', `UPDATE organizations SET plan = 'BUSINESS', kind = 'TEAM' WHERE id = '${account.orgId.replace(/[^a-z0-9]/gi, '')}'`]);
  const make = async (fullName: string, theme: Record<string, unknown>) => {
    const id = (await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName, theme } })).data.id;
    return (await account.api<{ id: string; slug: string }>(`/cards/${id}`, { method: 'PATCH', body: { isPublished: true, theme } })).data;
  };
  const mine = await make('Brand Owner', { lang: 'en' });
  const other = await make('Team Mate', { lang: 'en', accent: '#A33A17', font: 'cairo' });
  const accentOf = async (slug: string) => {
    await page.goto(`/c/${slug}`);
    return page.locator('[data-card-dir]').evaluate((e) => getComputedStyle(e).getPropertyValue('--p-accent').trim().toUpperCase());
  };

  await signIn(page, account);
  await page.goto(`/cards/${mine.id}?tab=brand`);
  await page.getByTestId('brand-logo-file').setInputFiles(join(__dirname, '../fixtures/logo.png'));
  // Its two colours, no third made of the blur between them; the card takes the first.
  await expect(page.getByTestId('logo-color')).toHaveCount(2);
  const first = (await page.getByTestId('logo-color').first().getAttribute('aria-label'))!;
  const org = (await account.api<{ branding: Record<string, string> }>('/orgs/current')).data.branding;
  expect(org.logo).toMatch(/\/uploads\//);
  expect(org.markOf).toBe(org.logo);
  await page.getByTestId('brand-dark').click();
  await page.getByTestId('step-done').click();
  await page.getByTestId('step-save').click();
  await expect.poll(async () => (await account.api<{ theme: Record<string, unknown> }>(`/cards/${mine.id}`)).data.theme).toMatchObject({ accent: first, cover: 'logo', bg: '#14171C' });
  await page.goto(`/cards/${mine.id}?tab=brand`);

  // Locked, the colours are the company's on the other card too; its font stays its own.
  await page.getByTestId('lock-colors').getByRole('switch').click();
  await expect(page.getByTestId('lock-colors').getByRole('switch')).toHaveAttribute('aria-checked', 'true');
  expect(await accentOf(other.slug)).toBe(first);
  await expect(page.locator('[data-card-dir]')).toHaveCSS('font-family', /Cairo/);

  // Changed on this card, people still see the shared colours until they are sent to the team.
  await page.goto(`/cards/${mine.id}?tab=colors`);
  await page.getByRole('textbox', { name: 'Main colour: colour code' }).fill('#0E7C86');
  await expect(page.getByTestId('team-apart')).toBeVisible();
  await page.getByRole('button', { name: 'Use it for the team' }).click();
  await expect(page.getByTestId('team-apart')).toHaveCount(0);
  expect(await accentOf(other.slug)).toBe('#0E7C86');

  // Unlocked, each card has its own look back.
  await page.goto(`/cards/${mine.id}?tab=brand`);
  await page.getByTestId('lock-colors').getByRole('switch').click();
  await expect(page.getByTestId('lock-colors').getByRole('switch')).toHaveAttribute('aria-checked', 'false');
  expect(await accentOf(other.slug)).toBe('#A33A17');
});
