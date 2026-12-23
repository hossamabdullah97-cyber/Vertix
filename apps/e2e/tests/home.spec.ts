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
  await expect(page.getByTestId('my-card')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await account.api('/leads', { body: { name: 'First Lead', phone: '01001112288', source: 'manual' } });
  await page.reload();
  // The card with how it is doing, then who is waiting, then the days.
  await expect(page.getByTestId('my-card')).toBeVisible();
  await expect(share).toHaveCount(0);
  const waiting = page.getByTestId('home-leads');
  await expect(waiting.getByRole('heading', { name: 'Waiting for your reply' })).toBeVisible();
  const [a, b] = [(await page.getByTestId('my-card').boundingBox())!, (await waiting.boundingBox())!];
  expect(b.y).toBeGreaterThan(a.y + a.height);
  await expect(waiting.getByRole('link', { name: /WhatsApp First Lead/ })).toHaveAttribute('href', /wa\.me\/201001112288/);
  // The card is sent on from here; a lead opens itself.
  await page.getByTestId('my-card').getByRole('button', { name: 'Share' }).click();
  await expect(page.getByRole('dialog').getByRole('link', { name: 'WhatsApp' })).toBeVisible();
  await page.keyboard.press('Escape');
  await waiting.getByRole('button', { name: /First Lead/ }).click();
  await expect(page).toHaveURL(/\/leads\?.*lead=/);
  await expect(page.getByTestId('lead-panel')).toContainText('01001112288');
});
