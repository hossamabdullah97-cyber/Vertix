import { expect, signIn, test } from './support';

type CardData = { isPublished: boolean; actions: { type: string; config: Record<string, unknown> }[] };

// On a phone the Studio is laid out for one hand: the card's own bar, four
// parts, one list of buttons added from a sheet, a short design part, the
// rest folded under "More", and Preview and Share always in reach.
test('on a phone, the Studio is a short one-hand editor', async ({ page, account }) => {
  const created = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Phone Studio' } });
  const id = created.data.id;
  const card = async () => (await account.api<CardData>(`/cards/${id}`)).data;

  await page.setViewportSize({ width: 412, height: 915 });
  await signIn(page, account);
  await page.goto(`/cards/${id}`);

  // The card's bar and four parts; Extras and Settings are one, "More".
  await expect(page.getByTestId('studio-phone-bar')).toContainText('Phone Studio');
  await expect(page.getByRole('tab')).toHaveCount(4);
  await expect(page.getByTestId('tab-more')).toBeVisible();

  // The photo and the cover are changed by tapping them, as they sit on the card.
  await expect(page.getByTestId('face-photo')).toBeVisible();
  await expect(page.getByTestId('face-cover')).toBeVisible();

  // Buttons: one list, and a new one from the sheet in the same steps as before.
  await page.getByTestId('tab-links').click();
  await page.getByTestId('links-add').click();
  const sheet = page.getByRole('dialog', { name: 'Add a button' });
  await expect(sheet).toBeVisible();
  await sheet.getByTestId('quick-add-INSTAGRAM').click();
  const composer = page.getByRole('dialog').filter({ has: page.getByLabel('Username') });
  await composer.getByLabel('Username').fill('@phone.studio');
  await composer.getByRole('button', { name: 'Add to card' }).click();
  await expect(page.getByTestId('links-list')).toContainText('Instagram');
  await expect(page.getByTestId('links-list')).toContainText('In the list');
  await expect.poll(async () => (await card()).actions.map((a) => a.config.url)).toEqual(['https://instagram.com/phone.studio']);

  // Design: a few first, the rest on request.
  await page.getByTestId('tab-design').click();
  await expect(page.locator('[data-testid^="template-"]')).toHaveCount(6);
  await page.getByTestId('designs-all').click();
  await expect.poll(() => page.locator('[data-testid^="template-"]').count()).toBeGreaterThan(6);

  // More: every part one closed row, opened with a tap.
  await page.getByTestId('tab-more').click();
  await expect.poll(() => page.getByTestId('studio-fold').count()).toBeGreaterThanOrEqual(5);
  await page.getByTestId('studio-fold').filter({ hasText: 'Settings' }).locator('summary').click();
  await expect(page.locator('input[value^="phone-studio"]').first()).toBeVisible();

  // Share: a draft goes live, and the sheet to send it opens.
  expect((await card()).isPublished).toBe(false);
  await page.getByTestId('studio-share').click();
  await expect.poll(async () => (await card()).isPublished).toBe(true);
  await expect(page.getByRole('dialog').getByRole('link', { name: /WhatsApp/ }).first()).toBeVisible();
});
