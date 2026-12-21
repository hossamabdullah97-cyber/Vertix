import { expect, signIn, test } from './support';

type CardData = { actions: { id: string; type: string; config: Record<string, unknown> }[] };

// The accounts form: each network typed, pasted from the app's Copy link in
// one tap, or checked by opening it; mistakes said before saving; one Save.
test('every account in one form: typed, pasted from the app, checked, saved together', async ({ page, account }) => {
  const created = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Accounts Person' } });
  const id = created.data.id;
  await account.api(`/cards/${id}/actions`, { body: { type: 'WEBSITE', config: { url: 'https://instagram.com/old.name' } } });
  const card = async () => (await account.api<CardData>(`/cards/${id}`)).data;

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 412, height: 915 });
  await signIn(page, account);
  await page.goto(`/cards/${id}`);

  // From the card: Add a button opens the form, with what the card has filled in.
  await page.getByTestId('oncard-add').click();
  const form = page.getByTestId('accounts-form');
  await expect(form).toBeVisible();
  await expect(form.locator('#account-INSTAGRAM')).toHaveValue('old.name');

  // Typed: a username, with Check opening exactly what the button will hold.
  await form.locator('#account-TIKTOK').fill('@accounts_tt');
  await expect(form.getByTestId('account-TIKTOK-check')).toHaveAttribute('href', 'https://tiktok.com/@accounts_tt');

  // A mistake is said at once, and nothing is saved until it is put right.
  await form.locator('#account-FACEBOOK').fill('accounts person');
  await expect(form.getByTestId('account-FACEBOOK')).toContainText('Usernames have no spaces.');
  await expect(page.getByTestId('accounts-save')).toBeDisabled();
  await form.locator('#account-FACEBOOK').fill('accounts.person');
  await expect(page.getByTestId('accounts-save')).toBeEnabled();

  // Pasted: the app's Copy link, tracking and all, becomes the username in one tap.
  await page.evaluate(() => navigator.clipboard.writeText('Check out my profile https://www.linkedin.com/in/accounts-person?trk=share'));
  await form.getByTestId('account-LINKEDIN-paste').click();
  await expect(form.locator('#account-LINKEDIN')).toHaveValue('accounts-person');
  // Another network's link, pasted in the wrong row, is said to be so.
  await page.evaluate(() => navigator.clipboard.writeText('https://x.com/accounts'));
  await form.getByTestId('account-SNAPCHAT-paste').click();
  await expect(form.getByTestId('account-SNAPCHAT')).toContainText('That’s a X / Twitter link');
  await expect(form.locator('#account-SNAPCHAT')).toHaveValue('');

  // Not known: the way to the app, at the person's own profile where it can.
  await form.getByTestId('account-FACEBOOK').getByRole('button', { name: /Don’t know it/ }).click();
  await expect(form.getByTestId('account-FACEBOOK-open')).toHaveAttribute('href', 'https://www.facebook.com/me');

  // Emptied, a row's button goes; one Save for every change.
  await form.locator('#account-INSTAGRAM').fill('');
  await page.getByTestId('accounts-save').click();
  await expect(form).toBeHidden();
  await expect
    .poll(async () => (await card()).actions.map((a) => String(a.config.url)).sort())
    .toEqual(['https://facebook.com/accounts.person', 'https://linkedin.com/in/accounts-person', 'https://tiktok.com/@accounts_tt']);
});
