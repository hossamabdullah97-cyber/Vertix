import { randomUUID } from 'node:crypto';
import { call, expect, publishedCard, signIn, test } from './support';

test('the owner hears what people do with the card as it happens, and chooses which', async ({ page, account }) => {
  const card = await publishedCard(account, 'Mona Adel');
  const does = (visitorId: string, type: string, metadata?: object) => call('/track', { body: { slug: card.slug, type, visitorId, metadata } });
  const heard = async () => ((await account.api('/notifications')).data as { type: string; metadata: Record<string, unknown> }[]).filter((n) => n.type.startsWith('card.'));

  // One visitor came by the code and saved the number, twice; nobody asked to hear of openings.
  const one = randomUUID();
  await does(one, 'VIEW', { via: 'qr' });
  await does(one, 'SAVE');
  await expect.poll(async () => (await heard()).length).toBe(1);
  await does(one, 'SAVE');
  await does(randomUUID(), 'CLICK', { kind: 'link', type: 'WHATSAPP' });
  await expect.poll(async () => (await heard()).map((n) => n.type)).toEqual(['card.clicked', 'card.saved']);

  // Said in the reader's words, and openings asked for from the settings.
  await signIn(page, account);
  await page.goto('/notifications');
  await expect(page.getByText('Someone saved your contact')).toBeVisible();
  await expect(page.getByText('From your QR code')).toBeVisible();
  await page.getByRole('button', { name: 'Notification settings' }).click();
  await expect(page.getByRole('switch', { name: 'Activity on my card' })).toHaveAttribute('aria-checked', 'true');
  const opened = page.getByRole('switch', { name: 'My card opened' });
  await expect(opened).toHaveAttribute('aria-checked', 'false');
  await opened.click();
  await expect.poll(async () => (await account.api('/notifications/preferences')).data).toContainEqual({ category: 'CARD_OPENED', inApp: true });

  // Two people at once are one notification that counts them.
  await does(randomUUID(), 'VIEW');
  await expect.poll(async () => (await heard())[0]).toMatchObject({ type: 'card.opened', metadata: { count: 1 } });
  await does(randomUUID(), 'VIEW');
  await expect.poll(async () => (await heard()).filter((n) => n.type === 'card.opened').map((n) => n.metadata.count)).toEqual([2]);
});
