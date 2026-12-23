import { expect, signIn, test } from './support';

type CardData = { isPublished: boolean; vcardData: Record<string, string>; actions: { type: string; config: Record<string, unknown> }[]; sections: { type: string; isVisible: boolean; content: Record<string, unknown> }[] };

// On a phone the card fills the screen, and a tool opens over it for each of
// its four parts: the cover, the details, the apps and the content.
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

  // The card alone, as wide as the screen; one thing scrolls, the card.
  const sheet = page.getByTestId('studio-sheet');
  const pane = page.getByTestId('studio-pane');
  const whole = (await stage.boundingBox())!;
  expect(whole.width).toBeGreaterThan(400);
  expect((await sheet.boundingBox())!.height).toBeLessThan(90);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);

  // A tool opens over the lower half; the card steps back above it, its whole cover in sight.
  await page.getByTestId('tab-info').click();
  await expect.poll(async () => (await stage.boundingBox())!.width).toBeLessThan(330);
  const inSight = async () => {
    const name = (await stage.locator('h1').boundingBox())!;
    const top = (await sheet.boundingBox())!.y;
    return name.y > 56 && name.y + name.height < top;
  };
  await expect.poll(inSight).toBe(true);
  // What is swiped is the tool; the card keeps its place.
  const kept = (await stage.boundingBox())!.y;
  await pane.hover();
  await page.mouse.wheel(0, 300);
  await expect.poll(() => pane.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
  expect(Math.abs((await stage.boundingBox())!.y - kept)).toBeLessThan(2);
  expect(await wide()).toBeLessThanOrEqual(0);

  // Typing: the card shrinks to a strip to leave room for the keyboard, and shows the words as they come.
  const tall = (await stage.boundingBox())!.height;
  await page.getByLabel('Job title').fill('Head of Sales');
  await expect.poll(async () => (await stage.boundingBox())!.height).toBeLessThan(tall / 1.5);
  await expect(stage).toContainText('Head of Sales');
  await page.getByLabel('About').fill('I build things people use.');
  // The keyboard takes the lower part of the screen: the field being written is still in sight above it.
  const keyboard = (height: number | null) =>
    page.evaluate((h) => {
      const v = window.visualViewport!;
      if (h) Object.defineProperty(v, 'height', { get: () => h, configurable: true });
      else delete (v as unknown as Record<string, unknown>).height;
      v.dispatchEvent(new Event('resize'));
    }, height);
  await keyboard(470);
  for (const field of ['#info-about', '#info-email', '#info-fullName'].map((id) => page.locator(id))) {
    await field.focus();
    await expect
      .poll(async () => {
        const [f, p] = [(await field.boundingBox())!, (await pane.boundingBox())!];
        return f.y >= p.y && f.y + Math.min(f.height, 60) <= 470;
      })
      .toBe(true);
  }
  await keyboard(null);
  await page.getByTestId('studio-done').click();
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
  const composer = page.getByTestId('composer');
  await composer.getByLabel('Username').fill('@phone.studio');
  await composer.getByRole('button', { name: 'Add to card' }).click();
  await expect(composer).toBeHidden();
  await expect(page.getByTestId('apps-on-card')).toContainText('Instagram');
  await expect(stage.locator('[data-edit^="action:"]')).toHaveCount(1);
  await expect.poll(async () => (await card()).actions.map((a) => a.config.url)).toEqual(['https://instagram.com/phone.studio']);
  expect(await wide()).toBeLessThanOrEqual(0);

  // The phone's Back puts the tool away and stays on the card; so does a pull down on its handle.
  await page.goBack();
  await expect.poll(async () => (await sheet.boundingBox())!.height).toBeLessThan(90);
  await expect(page).toHaveURL(new RegExp(`/cards/${id}`));
  await expect.poll(async () => (await stage.boundingBox())!.width).toBe(whole.width);
  // A part tapped on the card opens where it is changed.
  await stage.locator('button[data-edit="cover"]').click();
  await expect(page.getByTestId('tab-cover')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('cover-picker')).toBeVisible();
  await expect.poll(async () => (await sheet.boundingBox())!.height).toBeGreaterThan(400);
  const at = (await page.getByTestId('studio-handle').boundingBox())!;
  await page.mouse.move(at.x + at.width / 2, at.y + 8);
  await page.mouse.down();
  await page.mouse.move(at.x + at.width / 2, at.y + 300, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await sheet.boundingBox())!.height).toBeLessThan(90);

  // Settings are apart, from the menu, with a way back.
  await page.getByTestId('studio-phone-bar').getByRole('button', { name: 'More' }).click();
  await page.getByRole('menuitem', { name: 'Card settings' }).click();
  await expect(page.locator('input[value^="phone-studio"]').first()).toBeVisible();
  expect(await wide()).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Back to the card' }).click();
  await expect.poll(async () => (await sheet.boundingBox())!.height).toBeLessThan(90);

  // Share: a draft goes live, and the sheet to send it opens.
  expect((await card()).isPublished).toBe(false);
  await page.getByTestId('studio-phone-bar').getByTestId('studio-share').click();
  await expect.poll(async () => (await card()).isPublished).toBe(true);
  await expect(page.getByRole('dialog').getByRole('link', { name: /WhatsApp/ }).first()).toBeVisible();
});
