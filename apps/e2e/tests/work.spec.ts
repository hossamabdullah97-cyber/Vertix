import { join } from 'node:path';
import { expect, signIn, test } from './support';

type Card = { slug: string; theme: Record<string, unknown>; sections: { id: string; type: string; isVisible: boolean; content: Record<string, any> }[] };
const LOGO = join(__dirname, '../fixtures/logo.png');

// The video players are other companies' pages: an error in their own scripts,
// or the network to them, is not ours to pass or fail on.
test.beforeEach(({ page }) => page.route(/^https:\/\/([\w-]+\.)*(tiktok|youtube|youtube-nocookie|vimeo)\.com\//, (r) => r.fulfill({ contentType: 'text/html', body: '<title>A player</title>' })));

test('a restaurant says what it is, pastes its menu, and the card opens on it', async ({ page, account }) => {
  const id = (await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Lamma', theme: { lang: 'en' } } })).data.id;
  const card = async () => (await account.api<Card>(`/cards/${id}`)).data;
  const section = async (type: string) => (await card()).sections.find((s) => s.type === type);
  // The About is written with the details, apart from these.
  const kinds = async () => (await card()).sections.map((s) => s.type).filter((k) => k !== 'BIO');
  await page.setViewportSize({ width: 412, height: 745 });
  await signIn(page, account);
  await page.goto(`/cards/${id}?tab=content`);
  const row = (kind: string) => page.getByTestId(`work-${kind}`);
  const open = (kind: string) => row(kind).getByRole('button').first().click();
  const done = () => page.getByTestId('work-done').click();

  // The trade's own sections come first, by the names it uses.
  await page.getByTestId('trade-food').click();
  await expect(page.getByTestId('work-rows').locator('> div').first()).toContainText('Menu');
  await expect(page.getByTestId('work-main')).toContainText('Save my number');

  // Pasted whole: a line without a price is a heading.
  await open('MENU');
  await page.getByTestId('menu-bulk').fill('Mains\nBurger 185\nPizza - ٢١٠ EGP\nDrinks\nTea 25');
  await page.getByRole('button', { name: 'Add 3 items' }).click();
  await expect(page.getByTestId('menu-item')).toHaveCount(3);
  // Then an entry at a time from the keyboard: the price, then a new one.
  await page.getByTestId('menu-item').last().getByLabel('Price').press('Enter');
  await page.keyboard.type('Coffee');
  await page.keyboard.press('Enter');
  await page.keyboard.type('60');
  // Pictures chosen one after another, not waited for, all land.
  for (const i of [0, 1, 2]) await page.getByTestId('menu-item').nth(i).getByTestId('work-picture').setInputFiles(LOGO);
  const menu = async () => ((await section('MENU'))?.content.items ?? []) as { name: string; price: string; group: string; image?: string }[];
  await expect.poll(async () => (await menu()).filter((x) => x.image).length).toBe(3);
  expect((await menu()).map((x) => [x.group, x.name, x.price])).toEqual([['Mains', 'Burger', '185'], ['Mains', 'Pizza', '210'], ['Drinks', 'Tea', '25'], ['Drinks', 'Coffee', '60']]);
  await done();
  await expect(row('MENU')).toContainText('4 on the card');
  await expect(page.getByTestId('work-main')).toContainText('See the menu');

  // Hours, once for the week; an offer; a branch.
  await open('HOURS');
  await page.getByRole('button', { name: 'Open every day' }).click();
  await page.getByLabel('Saturday: opens at').fill('00:00');
  await page.getByLabel('Saturday: closes at').fill('23:59');
  await page.getByRole('button', { name: /Saturday.s hours for every day/ }).click();
  await done();
  await open('OFFERS');
  await page.getByLabel('The offer, e.g. 20% off').fill('Breakfast for two');
  await page.getByRole('button', { name: 'Add another offer' }).click();
  await page.getByLabel('The offer, e.g. 20% off').last().fill('Last year’s offer');
  await page.getByLabel('Last day').last().fill('2020-01-31');
  await page.getByLabel('Last day').last().blur();
  await expect(page.getByTestId('work-item').last()).toContainText('This day has passed');
  await done();
  await open('BRANCHES');
  await page.getByLabel('Branch name').fill('Zamalek');
  await page.getByLabel('Address').fill('26 July Street');
  await page.getByLabel('Phone number').fill('0100 555 0123');
  // Left at once: what was typed is not lost.
  await done();
  await expect.poll(async () => (await section('BRANCHES'))?.content.items?.[0]?.phone).toBe('0100 555 0123');
  // Made in its trade's order, whatever order they were filled in.
  await open('PORTFOLIO');
  await page.getByTestId('work-pictures').setInputFiles([LOGO, LOGO, LOGO]);
  await expect.poll(async () => (await section('PORTFOLIO'))?.content.images?.length).toBe(3);
  await done();
  await expect.poll(kinds).toEqual(['MENU', 'PORTFOLIO', 'HOURS', 'OFFERS', 'BRANCHES']);

  // Moved and dressed on the other page.
  await page.goto(`/cards/${id}?tab=details`);
  await page.getByTestId('look-sections').getByRole('button').first().click();
  await page.getByRole('button', { name: 'Move Offers up' }).click();
  await expect.poll(kinds).toEqual(['MENU', 'PORTFOLIO', 'OFFERS', 'HOURS', 'BRANCHES']);
  await page.getByTestId('menu-cards').click();
  await expect.poll(async () => (await card()).theme).toMatchObject({ trade: 'food', menu: 'cards', cta: null });

  // What a guest gets.
  await account.api(`/cards/${id}`, { method: 'PATCH', body: { isPublished: true } });
  await page.goto(`/c/${(await card()).slug}`);
  await page.getByTestId('card-first').click();
  await expect(page.getByRole('heading', { name: 'Menu' })).toBeInViewport();
  await expect(page.getByTestId('profile-panel')).toContainText('Pizza');
  await expect(page.getByTestId('open-now')).toHaveText(/Open now, until 11:59 PM/);
  await expect(page.getByTestId('profile-panel')).toContainText('Breakfast for two');
  await expect(page.getByTestId('profile-panel')).not.toContainText('Last year');
  await expect(page.getByRole('link', { name: 'Directions' })).toHaveAttribute('href', /maps.*Zamalek/);
  await expect(page.getByRole('link', { name: /555 0123/ })).toHaveAttribute('href', 'tel:01005550123');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test('a PDF is kept and opened, a disguised one is refused, and what was there before still shows', async ({ page, account }) => {
  const id = (await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Files Person', theme: { lang: 'en' } } })).data.id;
  // As they were stored before this: one video, one booking link.
  await account.api(`/cards/${id}/sections`, { body: { type: 'VIDEO', content: { videoUrl: 'https://youtu.be/dQw4w9WgXcQ', title: 'Our story' } } });
  await account.api(`/cards/${id}/sections`, { body: { type: 'BOOKING', content: { bookingUrl: 'https://cal.com/files', buttonLabel: 'Meet me' } } });
  const card = async () => (await account.api<Card>(`/cards/${id}`)).data;
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, account);
  await page.goto(`/cards/${id}`);
  await page.getByTestId('work-FILE').getByRole('button').first().click();
  await page.getByTestId('work-pdf').setInputFiles({ name: 'fake.pdf', mimeType: 'application/pdf', buffer: Buffer.from('<html><script>alert(1)</script></html>'.padEnd(300)) });
  await expect(page.getByTestId('work-item').getByRole('alert')).toContainText('Only PDF files are allowed');
  await page.getByTestId('work-pdf').setInputFiles({ name: 'summer_menu.pdf', mimeType: 'application/pdf', buffer: Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(400, 32)]) });
  await expect.poll(async () => (await card()).sections.find((s) => s.type === 'FILE')?.content.items?.[0]).toMatchObject({ name: 'summer menu', url: expect.stringMatching(/\/uploads\/[\w-]+\.pdf$/) });
  // The card beside the form turns to what is being written.
  await expect(page.getByTestId('card-stage').getByRole('link', { name: /summer menu/ })).toBeInViewport();
  const url = (await card()).sections.find((s) => s.type === 'FILE')!.content.items[0].url as string;
  const served = await page.request.get(url);
  expect([served.status(), served.headers()['content-type']]).toEqual([200, 'application/pdf']);
  await page.getByTestId('work-done').click();

  // The old video opens as a list of one, and takes another beside it.
  await page.getByTestId('work-VIDEO').getByRole('button').first().click();
  await expect(page.getByLabel('Paste the video link')).toHaveValue('https://youtu.be/dQw4w9WgXcQ');
  await page.getByRole('button', { name: 'Add another video' }).click();
  await page.getByLabel('Paste the video link').last().fill('https://www.tiktok.com/@nile/video/7301234567890123456');
  await expect.poll(async () => (await card()).sections.find((s) => s.type === 'VIDEO')?.content).toMatchObject({ title: 'Our story', videoUrl: 'https://youtu.be/dQw4w9WgXcQ', videos: [{ url: 'https://youtu.be/dQw4w9WgXcQ' }, { url: expect.stringContaining('tiktok') }] });
  await page.getByTestId('work-done').click();

  // Hidden with what it holds kept; deleted, and brought back.
  await page.getByTestId('work-FILE').getByRole('button').first().click();
  await page.getByTestId('work-show').getByRole('switch').click();
  await expect.poll(async () => (await card()).sections.find((s) => s.type === 'FILE')?.isVisible).toBe(false);
  await page.getByRole('button', { name: 'Delete section' }).click();
  await expect.poll(async () => (await card()).sections.some((s) => s.type === 'FILE')).toBe(false);
  await page.getByRole('status').filter({ hasText: 'Section removed' }).getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await card()).sections.some((s) => s.type === 'FILE')).toBe(true);

  await account.api(`/cards/${id}`, { method: 'PATCH', body: { isPublished: true } });
  await page.goto(`/c/${(await card()).slug}`);
  await expect(page.getByRole('link', { name: /Meet me/ })).toHaveAttribute('href', 'https://cal.com/files');
  await expect(page.locator('iframe')).toHaveCount(2);
});
