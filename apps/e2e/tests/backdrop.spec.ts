import { expect, publishedCard, signIn, test, WEB } from './support';

test('a card’s video call background is chosen, downloaded, and its visits are told apart', async ({ page, account, browser }) => {
  const card = await publishedCard(account, 'Mona Adel');
  await signIn(page, account);

  // From the card's own menu in the list.
  await page.goto('/cards');
  await page.getByRole('button', { name: 'More actions' }).first().click();
  await page.getByRole('menuitem', { name: 'Video call background' }).click();
  await expect(page).toHaveURL(new RegExp(`/cards/${card.id}/backdrop`));
  const picture = page.getByRole('img', { name: 'Video call background for Mona Adel' });
  await expect(picture).toBeVisible();
  await expect(picture).toHaveAttribute('src', /style=color/);

  // Another look and a part left out, kept for next time.
  await page.getByRole('radio', { name: 'Dark' }).click();
  await page.getByRole('switch', { name: 'Card link under the code' }).click();
  await expect(picture).toHaveAttribute('src', /style=dark&hide=link/);
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
  await expect(page.getByRole('switch', { name: 'Card link under the code' })).toHaveAttribute('aria-checked', 'false');

  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download the background' }).click()]);
  expect(file.suggestedFilename()).toBe(`vertex-background-${card.slug}.png`);

  // Drawn at the card's own address, for whoever has the link; nothing for one that is not there.
  const other = await browser.newContext();
  const visitor = await other.newPage();
  const drawn = await visitor.request.get(`${WEB}/c/${card.slug}/backdrop`);
  expect(drawn.status()).toBe(200);
  expect(drawn.headers()['content-type']).toBe('image/png');
  expect((await visitor.request.get(`${WEB}/c/no-such-card-here/backdrop`)).status()).toBe(404);
  await visitor.goto(`${WEB}/c/${card.slug}?via=video`);
  await expect.poll(async () => (await account.api('/analytics/referrers')).data).toEqual([{ referrer: 'video', events: 1, people: 1 }]);
  await other.close();
  await page.goto('/analytics?view=overview');
  await expect(page.getByText('Video call background')).toBeVisible();
});

test('a draft asks to be published before its background is made', async ({ page, account }) => {
  const { data } = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-indigo', fullName: 'Omar Ali' } });
  await signIn(page, account);
  await page.goto(`/cards/${data.id}/backdrop`);
  await page.getByRole('button', { name: 'Publish the card' }).click();
  await expect(page.getByRole('link', { name: 'Download the background' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Video call background for Omar Ali' })).toBeVisible();
});
