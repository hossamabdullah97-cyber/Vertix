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

  // A screen of its own, as in a phone app: no app bar above it and no bottom bar under it.
  await expect(page.getByRole('navigation', { name: 'Main sections' })).toBeHidden();
  await expect.poll(() => page.getByTestId('studio-phone-bar').evaluate((e) => e.getBoundingClientRect().top)).toBeLessThan(4);

  // It opens on the card itself: a tap on a part opens just that part.
  await expect(page.getByTestId('tab-card')).toHaveAttribute('aria-selected', 'true');
  // The card is part of the page, not a box with its own scroll: a swipe on a
  // short, new card still moves the page.
  // (On a tall phone the whole of it fits, with nothing to move: a shorter one here.)
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBe(0);
  await page.setViewportSize({ width: 412, height: 700 });
  const cardBox = (await page.getByTestId('oncard').boundingBox())!;
  await page.mouse.move(cardBox.x + cardBox.width / 2, Math.min(cardBox.y + cardBox.height / 2, 500));
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.setViewportSize({ width: 412, height: 915 });
  const onCard = page.getByTestId('oncard');
  await onCard.locator('h1[data-edit="identity"]').click();
  const form = page.getByRole('dialog', { name: 'Your details and links' });
  await expect(form.getByLabel('Full name')).toBeFocused();
  await form.getByLabel('Job title').fill('Head of Sales');
  await page.getByTestId('form-save').click();
  await expect(form).toBeHidden();
  await expect(onCard).toContainText('Head of Sales');
  await expect.poll(async () => (await account.api<{ vcardData: Record<string, string> }>(`/cards/${id}`)).data.vcardData.title).toBe('Head of Sales');

  // One button above the card says what is still missing, and opens the same form for all of it.
  await expect(page.getByTestId('oncard-edit')).toContainText('Still missing: photo, number, email, links, About');
  await page.getByTestId('oncard-edit').click();
  await form.getByLabel('About').fill('I build things people use.');
  await page.getByTestId('form-save').click();
  await expect(onCard).toContainText('I build things people use.');

  // The full profile is one tap away; there the photo and the cover are changed by tapping them.
  await page.getByTestId('oncard-second').click();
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

  // On the card, the new button is there, and a tap on it opens it to change.
  await page.getByTestId('tab-card').click();
  await onCard.locator('[data-edit^="action:"]').first().click();
  await expect(page.getByRole('dialog').filter({ has: page.getByLabel('Username') })).toBeVisible();
  await page.keyboard.press('Escape');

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
