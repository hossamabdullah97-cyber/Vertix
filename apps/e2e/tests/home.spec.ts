import { expect, signIn, test } from './support';

// A card that is live but not yet seen: Home hands over the card and the ways
// to send it, not a page of zeros. The first lead brings the numbers.
test('Home starts from sharing the card, and turns to the numbers with the first lead', async ({ page, account }) => {
  const card = (await account.api<{ id: string; slug: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Home Person', title: 'Founder' } })).data;
  await account.api(`/cards/${card.id}`, { method: 'PATCH', body: { isPublished: true } });
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, account);

  const share = page.getByTestId('share-first');
  await expect(share).toContainText('Your card is live');
  // The real card, and each way to send it.
  await expect(share).toContainText('Home Person');
  await expect(share.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', new RegExp(encodeURIComponent(`/c/${card.slug}`)));
  await expect(share.getByRole('link', { name: 'Show QR code' })).toHaveAttribute('href', '/meet');
  await expect(page.locator('main').getByRole('tab')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await account.api('/leads', { body: { name: 'First Lead', phone: '01001112288', source: 'manual' } });
  await page.reload();
  await expect(page.locator('main').getByRole('tab')).toHaveCount(4);
  await expect(share).toHaveCount(0);
  // On a phone, who is waiting comes before the numbers; a lead opens itself.
  const waiting = (await page.getByRole('heading', { name: 'Needs your attention' }).boundingBox())!;
  const numbers = (await page.locator('main').getByRole('tab').first().boundingBox())!;
  expect(waiting.y).toBeLessThan(numbers.y);
  await page.getByRole('link', { name: /First Lead/ }).click();
  await expect(page).toHaveURL(/\/leads\?.*lead=/);
});
