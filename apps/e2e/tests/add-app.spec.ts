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

  // Typed in its line.
  const line = (name: string) => page.getByRole('textbox', { name, exact: true });
  await line('TikTok').fill('@accounts_tt');
  await line('TikTok').press('Enter');
  await expect.poll(urls).toEqual(['https://tiktok.com/@accounts_tt']);

  // Mistakes in plain words, and nothing added until they are put right.
  await line('Facebook').fill('accounts person');
  await line('Facebook').press('Enter');
  await expect(page.getByTestId('app-FACEBOOK')).toContainText('Usernames have no spaces.');
  await line('Facebook').fill('https://x.com/accounts');
  await line('Facebook').press('Enter');
  await expect(page.getByTestId('app-FACEBOOK')).toContainText('That link is for another app.');
  expect(await urls()).toHaveLength(1);
  await line('Facebook').fill('');
  await line('Facebook').press('Enter');

  // Not known: help beside the line, with the way to the app, at the person's own profile where it can.
  await page.getByRole('button', { name: 'How do I find my Facebook account?' }).click();
  await dialog.getByRole('button', { name: /Don’t know it/ }).click();
  await expect(page.getByTestId('composer-open-app')).toHaveAttribute('href', 'https://www.facebook.com/me');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  // Pasted there with a tap: the username out of what the app copied, its tracking dropped, and Check to see it is the one.
  await copy('Check out my profile https://www.instagram.com/accounts.person?igsh=abc123');
  await page.getByRole('button', { name: 'How do I find my Instagram account?' }).click();
  await page.getByTestId('composer-paste').click();
  await expect(field).toHaveValue('accounts.person');
  await expect(page.getByTestId('composer-check')).toHaveAttribute('href', 'https://instagram.com/accounts.person');
  await page.getByTestId('composer-submit').click();
  await expect.poll(urls).toContain('https://instagram.com/accounts.person');

  // Removed from its logo, with a way back.
  await page.getByRole('button', { name: 'Change TikTok' }).click();
  await page.getByTestId('composer-delete').click();
  await expect.poll(urls).toEqual(['https://instagram.com/accounts.person']);
  await page.getByRole('button', { name: 'Undo', exact: true }).last().click();
  await expect.poll(async () => (await urls()).length).toBe(2);
});
