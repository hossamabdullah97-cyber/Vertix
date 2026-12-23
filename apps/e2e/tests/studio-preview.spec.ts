import { execFileSync } from 'node:child_process';
import { expect } from '@playwright/test';
import { signIn, test } from './support';

// The Studio's preview shows the card as visitors see it, whichever tab is open:
// payment links (kept by their own manager) and the badge a paid plan earns included.
test('the Studio preview shows payment links and the verified badge on every tab', async ({ page, account }) => {
  const db = (process.env.DATABASE_URL ?? 'postgresql://vertex:vertex@localhost:5432/vertex_connect').split('?')[0]!;
  execFileSync('psql', [db, '-c', `UPDATE organizations SET plan = 'PRO' WHERE id = '${account.orgId.replace(/[^a-z0-9]/gi, '')}'`]);
  const created = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-indigo', fullName: 'Preview Person', title: 'Owner' } });
  const id = created.data.id;
  await account.api(`/cards/${id}/payment-links`, { body: { platform: 'instapay', displayName: 'My InstaPay', url: 'https://ipn.eg/S/preview/instapay/abc' } });

  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, account);
  await page.goto(`/cards/${id}?tab=info`);
  const preview = page.getByTestId('card-stage');
  await expect(preview.getByText('My InstaPay')).toBeVisible();
  await expect(preview.getByText('preview@instapay')).toBeVisible();
  await expect(preview.getByRole('img', { name: 'Verified account' }).first()).toBeVisible();
});

// The card beside the tools is a way in too: a tap on a part opens where it is changed.
test('a tap on the card opens the part it is changed in', async ({ page, account }) => {
  const created = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-indigo', fullName: 'Tap Person', title: 'Owner' } });
  const id = created.data.id;
  await account.api(`/cards/${id}/actions`, { body: { type: 'WHATSAPP', config: { phone: '01001112223', isQuick: true } } });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, account);
  await page.goto(`/cards/${id}`);
  const stage = page.getByTestId('card-stage');

  await stage.locator('h1[data-edit="identity"]').click();
  await expect(page.getByRole('tab', { name: 'My details' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Full name')).toBeFocused();
  // Typed there, seen on the card at once.
  await page.getByLabel('Job title').fill('Managing Director');
  await expect(stage).toContainText('Managing Director');

  await stage.locator('[data-edit^="action:"]').click();
  await expect(page.getByTestId('composer').getByLabel('Phone number')).toHaveValue('01001112223');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('apps-rows')).toBeVisible();
  // The cover is changed on the other page.
  await stage.locator('button[data-edit="cover"]').click();
  await expect(page.getByRole('tab', { name: 'Card look' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('pattern-dots')).toBeVisible();
});

// The number is written once: the apps that carry it follow when it is changed.
test('a number changed in the details changes in the apps that carry it', async ({ page, account }) => {
  const id = (await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Number Person' } })).data.id;
  await account.api(`/cards/${id}`, { method: 'PATCH', body: { vcardData: { fullName: 'Number Person', phone: '01001112223' } } });
  for (const [type, phone] of [['CALL', '+20 100 111 2223'], ['WHATSAPP', '01001112223'], ['CALL', '0223334444']]) await account.api(`/cards/${id}/actions`, { body: { type, config: { phone } } });
  await signIn(page, account);
  await page.goto(`/cards/${id}?tab=info`);
  await page.getByTestId('info-more').locator('summary').first().click();
  await page.getByLabel('Mobile number').fill('01222233344');
  await page.getByLabel('Full name').click();
  const phones = async () => (await account.api<{ actions: { config: { phone: string } }[] }>(`/cards/${id}`)).data.actions.map((a) => a.config.phone);
  // What is typed while that is being saved stays, and is saved in its turn.
  await page.getByLabel('Job title').pressSequentially('Head of Interior Design', { delay: 25 });
  await expect.poll(phones).toEqual(['01222233344', '01222233344', '0223334444']);
  await expect.poll(async () => (await account.api<{ vcardData: Record<string, string> }>(`/cards/${id}`)).data.vcardData).toMatchObject({ phone: '01222233344', title: 'Head of Interior Design' });
  await expect(page.getByLabel('Job title')).toHaveValue('Head of Interior Design');
});
