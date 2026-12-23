import { expect, signIn, test } from './support';

type CardData = { isPublished: boolean; vcardData: Record<string, string>; actions: { type: string; config: Record<string, unknown> }[]; sections: { type: string; isVisible: boolean; content: Record<string, unknown> }[] };

// On a phone the editor is two pages that scroll, with nothing opening over
// them: a form, and the card's look with the card in sight over the choices.
test('on a phone, the editor is a form and a look, and the whole card is a tap away', async ({ page, account }) => {
  const created = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Phone Studio' } });
  const id = created.data.id;
  const card = async () => (await account.api<CardData>(`/cards/${id}`)).data;

  await page.setViewportSize({ width: 412, height: 745 });
  await signIn(page, account);
  await page.goto(`/cards/${id}`);
  const editor = page.getByTestId('editor');
  const aside = async () => editor.evaluate((e) => e.scrollWidth - e.clientWidth);

  // A screen of its own, as in a phone app: its bar at the top, no app bar above it and no bottom bar under it.
  await expect(page.getByTestId('studio-phone-bar')).toContainText('Phone Studio');
  await expect(page.getByRole('navigation', { name: 'Main sections' })).toBeHidden();
  await expect(page.getByRole('tab')).toHaveText(['My details', 'Card look']);
  expect(await aside()).toBe(0);

  // The form: its parts are a tap away, and what is written shows on the card.
  await page.getByLabel('Job title').fill('Head of Sales');
  await page.getByTestId('jump-apps').click();
  await expect(page.getByRole('heading', { name: 'Your numbers and accounts' })).toBeInViewport();
  await page.getByRole('textbox', { name: 'Instagram' }).fill('@phone.studio');
  await page.getByRole('textbox', { name: 'Instagram' }).press('Enter');
  await expect.poll(async () => (await card()).actions.map((a) => a.config.url)).toEqual(['https://instagram.com/phone.studio']);
  await page.getByTestId('jump-content').click();
  await page.getByTestId('work-all').click();
  await page.getByTestId('work-SOCIAL').getByRole('button').first().click();
  await page.getByLabel('Heading').fill('What I do');
  await page.getByRole('textbox', { name: 'Text', exact: true }).fill('Kitchens and living rooms.');
  // Drawn under what is typed, as the card will show it.
  await expect(page.getByTestId('work-preview')).toContainText('Kitchens and living rooms.');
  await page.getByTestId('work-done').click();
  await expect.poll(async () => (await card()).sections.find((s) => s.type === 'SOCIAL')).toMatchObject({ isVisible: true, content: { title: 'What I do', body: 'Kitchens and living rooms.' } });
  expect(await aside()).toBe(0);

  // The whole card, over the page; the phone's Back returns to where the form was.
  await page.getByTestId('see-card').click();
  const whole = page.getByTestId('card-preview');
  await expect(whole).toContainText('Head of Sales');
  await expect(whole).toContainText('Kitchens and living rooms.');
  await page.goBack();
  await expect(whole).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/cards/${id}`));
  // A part tapped on it opens where it is changed.
  await page.getByTestId('see-card').click();
  await whole.locator('h1[data-edit="identity"]').click();
  await expect(whole).toHaveCount(0);
  await expect(page.getByLabel('Full name')).toBeFocused();
  await expect(page.getByLabel('Full name')).toBeInViewport({ ratio: 1 });

  // The look: the card stands over its choices, and steps back to half its size as they are scrolled.
  await page.getByRole('tab', { name: 'Card look' }).click();
  const stage = page.getByTestId('card-stage');
  const height = async () => (await stage.boundingBox())!.height;
  await expect.poll(height).toBeGreaterThan(250);
  await editor.evaluate((e) => e.scrollTo(0, 500));
  await expect.poll(height).toBeLessThan(150);
  await expect(stage).toBeInViewport({ ratio: 1 });
  const groups = (await page.getByTestId('look-ready').boundingBox())!;
  // The choices then have most of the screen.
  expect(745 - groups.y - groups.height).toBeGreaterThan(745 * 0.58);
  // Another group keeps the card small, and starts at its top.
  await page.getByTestId('look-details').click();
  await expect.poll(height).toBeLessThan(150);
  await expect(page.getByTestId('look-cover')).toBeInViewport();
  // One low on the screen comes up as it opens.
  await page.getByTestId('look-buttons').getByRole('button').first().click();
  await expect(page.getByTestId('buttons-pill')).toBeInViewport({ ratio: 1 });
  await page.getByTestId('buttons-pill').click();
  expect(await aside()).toBe(0);
  // Tapped, the card is large again; tapped once more, it is whole.
  await page.getByTestId('stage-open').click();
  await expect.poll(height).toBeGreaterThan(250);
  await page.getByTestId('stage-open').click();
  await expect(whole).toBeVisible();
  await page.getByTestId('preview-back').click();

  // Settings are apart, from the menu, with a way back.
  await page.getByTestId('studio-phone-bar').getByRole('button', { name: 'More' }).click();
  await page.getByRole('menuitem', { name: 'Card settings' }).click();
  await expect(page.locator('input[value^="phone-studio"]').first()).toBeVisible();
  await page.getByRole('button', { name: 'Back to the card' }).click();
  await expect(page.getByRole('tab', { name: 'Card look' })).toHaveAttribute('aria-selected', 'true');

  // Share: a draft goes live, and the sheet to send it opens.
  expect((await card()).isPublished).toBe(false);
  await page.getByTestId('look-share').click();
  await expect.poll(async () => (await card()).isPublished).toBe(true);
  await expect(page.getByRole('dialog').getByRole('link', { name: /WhatsApp/ }).first()).toBeVisible();
});
