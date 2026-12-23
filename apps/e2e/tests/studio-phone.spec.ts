import { expect, signIn, test } from './support';

type CardData = { isPublished: boolean; vcardData: Record<string, string>; actions: { type: string; config: Record<string, unknown> }[]; sections: { type: string; isVisible: boolean; content: Record<string, unknown> }[] };

// On a phone the card stays in sight at the top while its four parts are
// changed under it: the cover, the details, the apps and the content.
test('on a phone, the card stays in sight while its four parts are changed', async ({ page, account }) => {
  const created = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Phone Studio' } });
  const id = created.data.id;
  const card = async () => (await account.api<CardData>(`/cards/${id}`)).data;

  await page.setViewportSize({ width: 412, height: 915 });
  await signIn(page, account);
  await page.goto(`/cards/${id}`);

  // A screen of its own, as in a phone app: its bar at the top, no app bar above it and no bottom bar under it.
  await expect(page.getByTestId('studio-phone-bar')).toContainText('Phone Studio');
  await expect(page.getByRole('navigation', { name: 'Main sections' })).toBeHidden();
  await expect.poll(() => page.getByTestId('studio-phone-bar').evaluate((e) => e.getBoundingClientRect().top)).toBeLessThan(4);
  await expect(page.getByRole('tab')).toHaveText(['Cover', 'Details', 'Apps', 'Content']);
  const stage = page.getByTestId('card-stage');
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

  // One thing scrolls, the page: the card keeps its place, and a swipe that starts on it moves the page too.
  await page.getByTestId('tab-info').click();
  const top = (await stage.boundingBox())!.y;
  const box = (await stage.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  expect(Math.abs((await stage.boundingBox())!.y - top)).toBeLessThan(2);
  expect(await wide()).toBeLessThanOrEqual(0);

  // Typing: the card shrinks to leave room for the keyboard, and shows the words as they come.
  const tall = (await stage.boundingBox())!.height;
  await page.getByLabel('Job title').fill('Head of Sales');
  await expect.poll(async () => (await stage.boundingBox())!.height).toBeLessThan(tall / 1.5);
  await expect(stage).toContainText('Head of Sales');
  await page.getByLabel('About').fill('I build things people use.');
  await page.getByTestId('tab-content').click();
  await expect.poll(async () => (await stage.boundingBox())!.height).toBe(tall);
  await expect(stage).toContainText('I build things people use.');
  await expect.poll(async () => (await card()).vcardData.title).toBe('Head of Sales');

  // Content: a switch puts it on and opens it; its own switch hides it with what it holds kept.
  await page.getByRole('switch', { name: 'Show Text on the card' }).click();
  await page.getByLabel('Heading').fill('What I do');
  await page.getByRole('textbox', { name: 'Text', exact: true }).fill('Kitchens and living rooms.');
  await page.getByRole('textbox', { name: 'Text', exact: true }).blur();
  await expect(stage).toContainText('Kitchens and living rooms.');
  await expect(stage).toContainText('What I do');
  await page.getByRole('switch', { name: 'Show Text on the card' }).click();
  await expect(stage).not.toContainText('What I do');
  await expect.poll(async () => (await card()).sections.find((s) => s.type === 'SOCIAL')).toMatchObject({ isVisible: false, content: { title: 'What I do', body: 'Kitchens and living rooms.' } });
  expect(await wide()).toBeLessThanOrEqual(0);

  // Apps: a logo, a username, and it is on the card with a tick.
  await page.getByTestId('tab-apps').click();
  await page.getByTestId('quick-add-INSTAGRAM').click();
  const composer = page.getByRole('dialog');
  await composer.getByLabel('Username').fill('@phone.studio');
  await composer.getByRole('button', { name: 'Add to card' }).click();
  await expect(composer).toBeHidden();
  await expect(page.getByTestId('apps-on-card')).toContainText('Instagram');
  await expect(stage.locator('[data-edit^="action:"]')).toHaveCount(1);
  await expect.poll(async () => (await card()).actions.map((a) => a.config.url)).toEqual(['https://instagram.com/phone.studio']);
  expect(await wide()).toBeLessThanOrEqual(0);

  // The whole card, as visitors get it, and back.
  await page.getByTestId('studio-see').click();
  await expect(page.getByRole('dialog', { name: 'Preview' })).toContainText('Phone Studio');
  await page.getByRole('button', { name: 'Back to editing' }).click();

  // Settings are apart, from the menu, with a way back.
  await page.getByTestId('studio-phone-bar').getByRole('button', { name: 'More' }).click();
  await page.getByRole('menuitem', { name: 'Card settings' }).click();
  await expect(page.locator('input[value^="phone-studio"]').first()).toBeVisible();
  expect(await wide()).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Back to the card' }).click();
  await expect(page.getByTestId('tab-cover')).toHaveAttribute('aria-selected', 'true');

  // Share: a draft goes live, and the sheet to send it opens.
  expect((await card()).isPublished).toBe(false);
  await page.getByTestId('studio-phone-bar').getByTestId('studio-share').click();
  await expect.poll(async () => (await card()).isPublished).toBe(true);
  await expect(page.getByRole('dialog').getByRole('link', { name: /WhatsApp/ }).first()).toBeVisible();
});
