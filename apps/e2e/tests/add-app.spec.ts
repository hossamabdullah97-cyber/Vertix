import { expect, signIn, test } from './support';

type CardData = { actions: { type: string; config: Record<string, unknown> }[] };

// Adding an app asks for one thing, and helps with it: a paste with one tap,
// the username taken out of whatever was copied, mistakes said in plain
// words, and the way to the app for whoever does not know their username.
test('an app is added by typing, by pasting, or from the app itself', async ({ page, account }) => {
  const id = (await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Accounts Person' } })).data.id;
  const urls = async () => (await account.api<CardData>(`/cards/${id}`)).data.actions.map((a) => a.config.url);
  const copy = (text: string) => page.evaluate((v) => navigator.clipboard.writeText(v), text);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 412, height: 915 });
  await signIn(page, account);
  await page.goto(`/cards/${id}?tab=apps`);
  const dialog = page.getByTestId('composer');
  const field = dialog.getByLabel('Username');

  // Typed, with Check opening exactly what the button will hold.
  await page.getByTestId('quick-add-TIKTOK').click();
  await field.fill('@accounts_tt');
  await expect(page.getByTestId('composer-check')).toHaveAttribute('href', 'https://tiktok.com/@accounts_tt');
  await page.getByTestId('composer-submit').click();
  await expect.poll(urls).toEqual(['https://tiktok.com/@accounts_tt']);

  // Pasted with a tap: the username out of what the app copied, its tracking dropped.
  await copy('Check out my profile https://www.instagram.com/accounts.person?igsh=abc123');
  await page.getByTestId('quick-add-INSTAGRAM').click();
  await page.getByTestId('composer-paste').click();
  await expect(field).toHaveValue('accounts.person');
  await page.getByTestId('composer-submit').click();
  await expect.poll(urls).toContain('https://instagram.com/accounts.person');

  // Mistakes in plain words, and nothing added until they are put right.
  await page.getByTestId('quick-add-FACEBOOK').click();
  await field.fill('accounts person');
  await page.getByTestId('composer-submit').click();
  await expect(dialog).toContainText('Usernames have no spaces.');
  await field.fill('https://x.com/accounts');
  await expect(dialog).toContainText('That link is for another app.');
  expect(await urls()).toHaveLength(2);
  // Not known: the way to the app, at the person's own profile where it can.
  await field.fill('');
  await dialog.getByRole('button', { name: /Don’t know it/ }).click();
  await expect(page.getByTestId('composer-open-app')).toHaveAttribute('href', 'https://www.facebook.com/me');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Removed from its logo, with a way back.
  await page.getByRole('button', { name: 'Change TikTok' }).click();
  await page.getByTestId('composer-delete').click();
  await expect.poll(urls).toEqual(['https://instagram.com/accounts.person']);
  await page.getByRole('button', { name: 'Undo', exact: true }).last().click();
  await expect.poll(async () => (await urls()).length).toBe(2);
});
