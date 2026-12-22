import { join } from 'node:path';
import { expect, signIn, test } from './support';

type CardData = {
  vcardData: Record<string, string>;
  actions: { id: string; type: string; config: Record<string, unknown> }[];
  sections: { type: string; content: Record<string, unknown> }[];
};
const PHONE = { width: 412, height: 915 };
const destinations = (c: CardData) => c.actions.map((a) => `${a.type}:${a.config.url ?? a.config.phone ?? a.config.email}`);

// The card's one form: who, how to reach them, accounts and About, in one
// screen and one Save. A number is written once; a paste finds its own place.
test('a new card is filled in one form, the number once, with one save', async ({ page, account }) => {
  const id = (await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Form Person' } })).data.id;
  const card = async () => (await account.api<CardData>(`/cards/${id}`)).data;
  await page.setViewportSize(PHONE);
  await signIn(page, account);
  await page.goto(`/cards/${id}`);

  await page.getByTestId('oncard-edit').click();
  const form = page.getByTestId('card-form');
  await expect(form.getByLabel('Full name')).toHaveValue('Form Person');
  await form.getByLabel('Job title').fill('Sales Manager');
  // Enter moves on to the next field, as the phone keyboard's "next".
  await form.getByLabel('Job title').press('Enter');
  await expect(form.getByLabel('Company')).toBeFocused();
  await page.keyboard.type('Nile Foods');
  await form.getByLabel('Mobile number').fill('01001112223');
  await expect(form.getByTestId('form-same-whatsapp')).toBeChecked();
  await form.getByRole('textbox', { name: 'Email' }).fill('form@person.example');
  await form.locator('#account-INSTAGRAM').fill('form.person');
  await form.locator('#account-WEBSITE').fill('nilefoods.example');
  await form.getByLabel('About').fill('I help restaurants.');
  await page.getByTestId('form-save').click();
  await expect(form).toBeHidden();

  await expect
    .poll(async () => destinations(await card()))
    .toEqual(['CALL:01001112223', 'WHATSAPP:01001112223', 'EMAIL:form@person.example', 'WEBSITE:https://instagram.com/form.person', 'WEBSITE:https://nilefoods.example']);
  const made = await card();
  expect(made.vcardData).toMatchObject({ title: 'Sales Manager', company: 'Nile Foods', phone: '01001112223', email: 'form@person.example' });
  expect(made.sections.map((s) => [s.type, s.content.body])).toEqual([['BIO', 'I help restaurants.']]);

  // A new number, changed once, is changed in the call, WhatsApp and the saved contact.
  await page.getByTestId('oncard-edit').click();
  await form.getByLabel('Mobile number').fill('01222233344');
  await page.getByTestId('form-save').click();
  await expect(form).toBeHidden();
  await expect.poll(async () => destinations(await card()).slice(0, 2)).toEqual(['CALL:01222233344', 'WHATSAPP:01222233344']);
  expect((await card()).vcardData.phone).toBe('01222233344');
});

test('accounts: typed, pasted into any row, checked, mistakes said, emptied', async ({ page, account }) => {
  const id = (await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Accounts Person' } })).data.id;
  await account.api(`/cards/${id}/actions`, { body: { type: 'WEBSITE', config: { url: 'https://instagram.com/old.name' } } });
  const card = async () => (await account.api<CardData>(`/cards/${id}`)).data;
  const copy = (text: string) => page.evaluate((v) => navigator.clipboard.writeText(v), text);

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize(PHONE);
  await signIn(page, account);
  await page.goto(`/cards/${id}`);
  await page.getByTestId('oncard-edit').click();
  const form = page.getByTestId('card-form');
  await expect(form.locator('#account-INSTAGRAM')).toHaveValue('old.name');

  // Typed, with Check opening exactly what the button will hold.
  await form.locator('#account-TIKTOK').fill('@accounts_tt');
  await expect(form.getByTestId('account-TIKTOK-check')).toHaveAttribute('href', 'https://tiktok.com/@accounts_tt');

  // A mistake is said when the field is left, and Save goes to it rather than saving.
  await form.locator('#account-FACEBOOK').fill('accounts person');
  await page.getByTestId('form-save').click();
  await expect(form.getByTestId('account-FACEBOOK')).toContainText('Usernames have no spaces.');
  await expect(form.locator('#account-FACEBOOK')).toBeFocused();
  // Not known: the way to the app, at the person's own profile where it can.
  await form.locator('#account-FACEBOOK').fill('');
  await form.getByTestId('account-FACEBOOK').getByRole('button', { name: /Don’t know it/ }).click();
  await expect(form.getByTestId('account-FACEBOOK-open')).toHaveAttribute('href', 'https://www.facebook.com/me');
  await form.locator('#account-FACEBOOK').fill('accounts.person');

  // Pasted into the wrong row, an app's link goes to its own, tracking dropped, and says so.
  await copy('Check out my profile https://x.com/accounts?s=21');
  await form.getByTestId('account-LINKEDIN-paste').click();
  await expect(form.locator('#account-LINKEDIN')).toHaveValue('');
  await expect(form.getByTestId('account-LINKEDIN')).toContainText('Added to its place: X / Twitter');
  await expect(form.locator('#account-TWITTER')).toHaveValue('accounts');
  // Several at once, each to its row; one the form has no row for is added as well.
  await copy('linkedin.com/in/accounts-person and t.me/accounts, call +20 100 111 2223');
  await form.getByTestId('account-LINKEDIN-paste').click();
  await expect(form.locator('#account-LINKEDIN')).toHaveValue('accounts-person');
  await expect(form.getByLabel('Mobile number')).toHaveValue('+20 100 111 2223');
  await expect(form.getByTestId('form-others')).toContainText('Telegram');
  await form.getByTestId('form-same-whatsapp').uncheck();

  // Emptied, a row's button goes; one Save for every change.
  await form.locator('#account-INSTAGRAM').fill('');
  await page.getByTestId('form-save').click();
  await expect(form).toBeHidden();
  await expect
    .poll(async () => destinations(await card()).sort())
    .toEqual([
      'CALL:+20 100 111 2223',
      'LINKEDIN:https://linkedin.com/in/accounts-person',
      'WEBSITE:https://facebook.com/accounts.person',
      'WEBSITE:https://t.me/accounts',
      'WEBSITE:https://tiktok.com/@accounts_tt',
      'WEBSITE:https://x.com/accounts',
    ]);
});

test('closing the form with something unsaved asks first; with nothing, it just closes', async ({ page, account }) => {
  const id = (await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Closing Person' } })).data.id;
  await page.setViewportSize(PHONE);
  await signIn(page, account);
  await page.goto(`/cards/${id}`);
  const form = page.getByTestId('card-form');

  await page.getByTestId('oncard-edit').click();
  await expect(form).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();

  await page.getByTestId('oncard-edit').click();
  await form.getByLabel('Job title').fill('Typed');
  await page.keyboard.press('Escape');
  await expect(form).toContainText('You have changes that are not saved.');
  await page.getByTestId('form-discard').click();
  await expect(form).toBeHidden();
  await page.getByTestId('oncard-edit').click();
  await expect(form.getByLabel('Job title')).toHaveValue('');
  await form.getByLabel('Job title').fill('Kept');
  await page.keyboard.press('Escape');
  await page.getByTestId('form-save').click();
  await expect(form).toBeHidden();
  await expect.poll(async () => (await account.api<CardData>(`/cards/${id}`)).data.vcardData.title).toBe('Kept');
});

test('the photo is changed from inside the form, and what was typed stays', async ({ page, account }) => {
  const id = (await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Photo Person' } })).data.id;
  await page.setViewportSize(PHONE);
  await signIn(page, account);
  await page.goto(`/cards/${id}`);
  const form = page.getByTestId('card-form');
  await page.getByTestId('oncard-edit').click();
  await form.getByLabel('Job title').fill('Photographer');

  await form.locator('input[type=file]').first().setInputFiles(join(__dirname, '../fixtures/paper-card-qr.png'));
  // The picture is placed over the whole screen, not inside the sheet; Escape puts only it away.
  const crop = page.getByRole('dialog').filter({ has: page.getByTestId('crop-done') });
  await expect(crop).toBeVisible();
  await expect.poll(async () => Math.round((await crop.boundingBox())!.y + (await crop.boundingBox())!.height)).toBe(PHONE.height);
  await page.keyboard.press('Escape');
  await expect(crop).toBeHidden();
  await expect(form.getByLabel('Job title')).toHaveValue('Photographer');

  await form.locator('input[type=file]').first().setInputFiles(join(__dirname, '../fixtures/paper-card-qr.png'));
  await page.getByTestId('crop-done').click();
  await expect(form.getByTestId('form-photo').locator('img')).toBeVisible();
  await page.getByTestId('form-save').click();
  await expect(form).toBeHidden();
  const saved = async () => (await account.api<CardData>(`/cards/${id}`)).data.vcardData;
  await expect.poll(async () => (await saved()).title).toBe('Photographer');
  expect((await saved()).avatar).toMatch(/\/uploads\//);
});
