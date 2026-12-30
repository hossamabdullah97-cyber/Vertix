import { expect, publishedCard, signIn, test, WEB } from './support';

test('a card’s email signature is copied with its looks, and its visits are told apart', async ({ page, account, context, browser }) => {
  const card = await publishedCard(account, 'Mona Adel');
  await account.api(`/cards/${card.id}/actions`, { body: { type: 'CALL', config: { phone: '01001112223' } } });
  await account.api(`/cards/${card.id}/actions`, { body: { type: 'WEBSITE', config: { url: 'https://instagram.com/mona' } } });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: WEB });
  await signIn(page, account);

  // From the card's own menu in the list.
  await page.goto('/cards');
  await page.getByRole('button', { name: 'More actions' }).first().click();
  await page.getByRole('menuitem', { name: 'Email signature' }).click();
  await expect(page).toHaveURL(new RegExp(`/cards/${card.id}/signature`));
  const mail = page.frameLocator('[data-testid=signature-preview]');
  await expect(mail.locator('#signature')).toContainText('Mona Adel');
  await expect(mail.getByAltText('Instagram')).toBeVisible();

  // A part switched off, and the choice kept for next time.
  await page.getByRole('switch', { name: 'Phone' }).click();
  await expect(mail.locator('#signature')).not.toContainText('0100');
  await page.reload();
  await expect(page.getByRole('switch', { name: 'Phone' })).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('switch', { name: 'Phone' }).click();

  await page.getByRole('button', { name: 'Copy signature' }).click();
  await expect(page.getByRole('button', { name: /^Copied/ })).toBeVisible();
  const copied = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    return { html: await (await item!.getType('text/html')).text(), text: await (await item!.getType('text/plain')).text() };
  });
  expect(copied.text).toContain('01001112223');
  expect(copied.html).toContain('0100 111 2223');
  expect(copied.html).toContain(`/c/${card.slug}?via=signature`);

  // Whoever gets the email sees the pictures without signing in, and their visit says where it came from.
  const other = await browser.newContext();
  const visitor = await other.newPage();
  const face = await visitor.request.get(`${WEB}/c/${card.slug}/face`);
  expect(face.status()).toBe(200);
  expect(face.headers()['content-type']).toBe('image/png');
  expect((await visitor.request.get(`${WEB}/c/no-such-card-here/face`)).status()).toBe(404);
  await visitor.goto(`${WEB}/c/${card.slug}?via=signature`);
  await expect.poll(async () => (await account.api('/analytics/referrers')).data).toEqual([{ referrer: 'signature', events: 1, people: 1 }]);
  await other.close();
  await page.goto('/analytics?view=overview');
  await expect(page.getByText('Email signature')).toBeVisible();
});

test('a draft asks to be published before its signature is copied', async ({ page, account }) => {
  const { data } = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-indigo', fullName: 'Omar Ali' } });
  await signIn(page, account);
  await page.goto(`/cards/${data.id}/signature`);
  await expect(page.getByRole('button', { name: 'Copy signature' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Publish the card' }).click();
  await expect(page.getByRole('button', { name: 'Copy signature' })).toBeEnabled();
});

test('on a phone, the card’s menu opens over the editor’s tabs, and sharing leads to the signature', async ({ page, account }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const card = await publishedCard(account, 'Mona Adel');
  await signIn(page, account);
  await page.goto(`/cards/${card.id}`);
  await page.locator('header').getByRole('button', { name: 'More' }).click();
  // The first line of the menu: the tabs used to lie over it.
  await page.getByRole('menuitem', { name: 'Share' }).click();
  await page.getByRole('dialog').getByRole('link', { name: /Email signature/ }).click();
  await expect(page).toHaveURL(new RegExp(`/cards/${card.id}/signature`));
});
