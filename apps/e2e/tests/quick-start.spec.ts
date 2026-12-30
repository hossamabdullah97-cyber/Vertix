import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import type { Page } from '@playwright/test';
import { call, closeAccount, expect, PASSWORD, signIn, test, type Account } from './support';

/** An app picked by its logo, with what it opens. */
async function pickApp(page: Page, key: string, field: string, value: string) {
  await page.getByTestId(`quickstart-app-${key}`).click();
  const dialog = page.getByTestId('composer');
  await dialog.getByLabel(field, { exact: true }).fill(value);
  await page.getByTestId('composer-submit').click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId(`quickstart-app-${key}`)).toHaveAttribute('aria-pressed', 'true');
}

test('what the guided start asks for is kept on the card, not only as its buttons', async ({ page, account }) => {
  const created = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-indigo' } });
  expect(created.status, JSON.stringify(created.data)).toBe(201);

  await signIn(page, account);
  await page.goto(`/cards/${created.data.id}`);
  await page.getByLabel('Full name').fill('Hossam Abdullah');
  await page.getByLabel('Job title').fill('Founder');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('textbox', { name: 'Mobile' }).fill('+201029665534');
  // WhatsApp on another number: untick, and its own field appears.
  await page.getByTestId('quickstart-wa-same').uncheck();
  await page.getByRole('textbox', { name: 'WhatsApp', exact: true }).fill('+201129052244');
  // The other apps by their logos, each asked for on its own.
  await pickApp(page, 'EMAIL', 'Email address', 'hossam@example.test');
  await pickApp(page, 'WEBSITE', 'Link', 'https://vertex.example');
  await page.getByRole('button', { name: 'Create my card' }).click();
  await expect(page.getByRole('heading', { name: /Your card is ready/ })).toBeVisible();

  // The card's own details: what the studio's fields and the saved contact read.
  await expect
    .poll(async () => (await account.api<{ vcardData: Record<string, string> }>(`/cards/${created.data.id}`)).data.vcardData)
    .toMatchObject({ fullName: 'Hossam Abdullah', title: 'Founder', phone: '+201029665534', email: 'hossam@example.test', website: 'https://vertex.example' });
  // And its buttons, as before (added one after another once the details are saved).
  await expect
    .poll(async () => (await account.api<{ actions: { type: string }[] }>(`/cards/${created.data.id}`)).data.actions.map((a) => a.type))
    .toEqual(['WHATSAPP', 'CALL', 'EMAIL', 'WEBSITE']);

  // The editor shows them filled in, and the steps they make up ticked.
  await page.reload();
  await expect(page.getByTestId('step-info')).toContainText('Hossam Abdullah · Founder');
  await page.getByTestId('step-apps').click();
  await expect(page.getByTestId('app-CALL')).toContainText('+201029665534');
  await expect(page.getByTestId('app-WHATSAPP')).toContainText('+201129052244');
  await expect(page.getByTestId('app-EMAIL')).toContainText('hossam@example.test');
});

test('a photo of the paper card fills the card in, and it can go live from there', async ({ page, account }) => {
  const created = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-indigo' } });
  expect(created.status).toBe(201);
  const id = created.data.id;

  await signIn(page, account);
  await page.goto(`/cards/${id}`);
  // A card with a vCard QR code: read exactly, on this device.
  await page.getByTestId('quickstart-photo').setInputFiles(join(__dirname, '../fixtures/paper-card-qr.png'));
  await expect(page.getByRole('heading', { name: 'We read your card' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByLabel('Full name')).toHaveValue('Salma Fathy');
  await expect(page.getByLabel('Job title')).toHaveValue('Marketing Manager');
  await expect(page.getByLabel('Company')).toHaveValue('Nile Foods');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('textbox', { name: 'Mobile' })).toHaveValue('+201112223344');
  await expect(page.getByTestId('quickstart-wa-same')).toBeChecked();
  await expect(page.getByTestId('quickstart-app-EMAIL')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('quickstart-app-WEBSITE')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Create my card' }).click();
  // Live at once, in the paper card's own colour.
  await expect(page.getByRole('heading', { name: /Your card is ready/ })).toBeVisible();

  const card = (await account.api<{ isPublished: boolean; vcardData: Record<string, string>; theme: { accent: string }; actions: { type: string }[] }>(`/cards/${id}`)).data;
  expect(card.vcardData).toMatchObject({ fullName: 'Salma Fathy', title: 'Marketing Manager', company: 'Nile Foods', phone: '+201112223344', email: 'salma@nilefoods.example' });
  expect(card.actions.map((a) => a.type)).toEqual(['WHATSAPP', 'CALL', 'EMAIL', 'WEBSITE']);
  expect(card.theme.accent).not.toBe('#534ab7');
  await expect.poll(async () => (await account.api<{ isPublished: boolean }>(`/cards/${id}`)).data.isPublished).toBe(true);
  await page.getByTestId('quickstart-edit').click();
  await expect(page.getByTestId('step-look')).toBeVisible();
});

test('from sign-up to a live card: what the account knows is not asked again', async ({ page }) => {
  const email = `e2e-first-card-${randomBytes(4).toString('hex')}@example.test`;
  await page.setViewportSize({ width: 412, height: 915 });
  await page.goto('/login?mode=register');
  await page.getByLabel('Your name').fill('Mona Adel');
  await page.locator('input[autocomplete=email]').fill(email);
  await page.locator('input[type=password]').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();

  // Straight into the card, with no welcome or reminder in the way, and the name already there.
  await page.waitForURL(/\/cards\/[^/?]+/);
  await expect(page.getByLabel('Full name')).toHaveValue('Mona Adel');
  await expect(page.getByRole('dialog', { name: /Welcome/ })).toHaveCount(0);
  await expect(page.getByText('Confirm your email')).toHaveCount(0);
  await page.getByLabel('Job title').fill('Sales Manager');
  // A screen of its own on a phone, with its own way back; and the preview is the card itself, following the typing.
  await expect(page.getByTestId('quickstart-bar')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main sections' })).toBeHidden();
  await expect(page.getByTestId('quickstart-preview')).toContainText('Sales Manager');
  await expect(page.getByTestId('quickstart-preview')).toContainText('Exchange');
  await expect(page.getByTestId('quickstart-step')).toHaveText('1 of 3');
  await page.getByRole('button', { name: 'Continue' }).click();

  // A photo or a colour, with the card above it changing as it is picked.
  await page.getByTestId('cover-photo').click();
  await page.getByTestId('cover-office').click();
  await expect(page.getByTestId('quickstart-preview').locator('img[src$="/covers/office.jpg"]')).toBeVisible();
  await page.getByRole('button', { name: '#14284B' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();

  // One number for calls and WhatsApp; the email is the account's.
  await expect(page.getByTestId('quickstart-app-EMAIL')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('textbox', { name: 'Mobile' }).fill('01001234567');
  await page.getByRole('button', { name: 'Create my card' }).click();
  await expect(page.getByRole('heading', { name: /Your card is ready/ })).toBeVisible();
  // Its share card and colours fit the phone's width: nothing runs off to the side.
  await page.setViewportSize({ width: 360, height: 800 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  const login = await call<{ accessToken: string }>('/auth/login', { body: { email, password: PASSWORD } });
  const claims = JSON.parse(Buffer.from(login.data.accessToken.split('.')[1]!, 'base64url').toString());
  const a = { email, password: PASSWORD, token: login.data.accessToken, orgId: claims.orgId } as Account;
  a.api = (path, opts = {}) => call(path, { ...opts, token: a.token, orgId: a.orgId });
  try {
    const cards = (await a.api<{ id: string; isPublished: boolean }[]>('/cards')).data;
    expect(cards).toHaveLength(1);
    expect(cards[0]!.isPublished).toBe(true);
    const card = (await a.api<{ vcardData: Record<string, string>; actions: { type: string; config: { phone?: string } }[] }>(`/cards/${cards[0]!.id}`)).data;
    expect(card.vcardData).toMatchObject({ fullName: 'Mona Adel', title: 'Sales Manager', phone: '01001234567', email });
    expect(card.actions.map((x) => x.type)).toEqual(['WHATSAPP', 'CALL', 'EMAIL']);
    expect(card.actions[0]!.config.phone).toBe('01001234567');

    // The photo picked on the second step is its cover, and the colour beside it its button's.
    const made = (await a.api<{ theme: { accent: string }; vcardData: { coverImage: string } }>(`/cards/${cards[0]!.id}`)).data;
    expect(made.theme.accent).toBe('#14284B');
    expect(made.vcardData.coverImage).toMatch(/\/covers\/office\.jpg$/);

    // On into the studio: the welcome does not pop up over it, the card being made.
    await page.getByTestId('quickstart-edit').click();
    // On a phone the list of steps opens with the card in small.
    await expect(page.getByTestId('card-stage')).toBeVisible();
    await expect(page.getByTestId('studio-phone-bar').getByTestId('see-card')).toBeVisible();
    await expect(page.getByRole('dialog', { name: /Welcome/ })).toHaveCount(0);

    // The card as visitors see it: the name once (a person's own workspace is not a
    // company line under it), and it ends at its buttons, with no empty panel below.
    const slug = (await a.api<{ slug: string }>(`/cards/${cards[0]!.id}`)).data.slug;
    const visitor = await page.context().browser()!.newPage();
    await visitor.goto(`/c/${slug}`);
    await expect(visitor.getByRole('heading', { name: 'Mona Adel' })).toBeVisible();
    await expect(visitor.locator('p').filter({ hasText: /^Mona Adel$/ })).toHaveCount(0);
    // Not an empty panel: the ways to reach them, written out, and the foot of the card at the foot of the screen.
    const panel = visitor.getByTestId('profile-panel');
    await expect(panel.getByRole('link', { name: /WhatsApp/ })).toContainText('0100 123 4567');
    await expect(panel.getByRole('link', { name: /Email/ })).toContainText(email);
    const foot = (await visitor.getByRole('link', { name: /Make a card like this/ }).boundingBox())!;
    expect(foot.y + foot.height).toBeGreaterThan(visitor.viewportSize()!.height * 0.8);
    await visitor.close();

    // The welcome is not waiting on the home page afterwards: its one step is done.
    await page.goto('/dashboard');
    await expect(page.getByRole('dialog', { name: /Welcome/ })).toHaveCount(0);
  } finally {
    await closeAccount(a);
  }
});
