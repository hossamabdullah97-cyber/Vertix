import { expect, signIn, test } from './support';

type CardData = { isPublished: boolean; vcardData: Record<string, string>; theme: Record<string, unknown>; actions: { type: string; config: Record<string, unknown> }[]; sections: { type: string; isVisible: boolean; content: Record<string, unknown> }[] };

// The editor is a list of steps. Each opens on a page of its own with a button
// that saves it, and comes back to the list.
test('on a phone, a card is finished step by step, and the whole card is a tap away', async ({ page, account }) => {
  const created = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Phone Studio' } });
  const id = created.data.id;
  const card = async () => (await account.api<CardData>(`/cards/${id}`)).data;

  await page.setViewportSize({ width: 412, height: 745 });
  await signIn(page, account);
  await page.goto(`/cards/${id}`);
  const aside = async () => page.getByTestId('editor-body').evaluate((e) => e.scrollWidth - e.clientWidth);
  const save = () => page.getByTestId('step-save').click();

  // A screen of its own, as in a phone app: its bar at the top, no app bar above it and no bottom bar under it.
  await expect(page.getByTestId('studio-phone-bar')).toContainText('Phone Studio');
  await expect(page.getByRole('navigation', { name: 'Main sections' })).toBeHidden();
  await expect(page.getByTestId('steps-done')).toHaveText('0 of 4 done');
  await expect(page.getByTestId('step-info')).toContainText('Next:');
  expect(await aside()).toBe(0);

  // Who: saved, and the next step stands out.
  await page.getByTestId('step-info').click();
  await page.getByLabel('Job title').fill('Head of Sales');
  await save();
  await expect(page.getByTestId('steps-done')).toHaveText('1 of 4 done');
  await expect(page.getByTestId('step-info')).toContainText('Phone Studio · Head of Sales');
  await expect(page.getByTestId('step-apps')).toContainText('Next:');
  expect((await card()).vcardData.title).toBe('Head of Sales');

  // How to be reached: with nothing there yet, straight to picking the first.
  await page.getByTestId('step-apps').click();
  await page.getByTestId('add-INSTAGRAM').click();
  await page.getByTestId('composer').getByLabel('Username').fill('@phone.studio');
  await page.getByTestId('composer-submit').click();
  await expect(page.getByTestId('apps-rows')).toContainText('phone.studio');
  expect((await card()).actions.map((a) => a.config.url)).toEqual(['https://instagram.com/phone.studio']);
  await page.getByTestId('step-done').click();

  // A section among the extras, drawn under what is typed as the card will show it.
  await page.getByTestId('step-more').click();
  await page.getByTestId('work-all').click();
  await page.getByTestId('work-SOCIAL').click();
  await page.getByLabel('Heading').fill('What I do');
  await page.getByRole('textbox', { name: 'Text', exact: true }).fill('Kitchens and living rooms.');
  await expect(page.getByTestId('work-preview')).toContainText('Kitchens and living rooms.');
  await save();
  await expect(page.getByTestId('work-rows')).toContainText('What I do');
  expect((await card()).sections.find((s) => s.type === 'SOCIAL')).toMatchObject({ isVisible: true, content: { title: 'What I do', body: 'Kitchens and living rooms.' } });
  expect(await aside()).toBe(0);
  await page.getByTestId('step-back').click();

  // The whole card, over the page; the phone's Back returns to it.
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
  await page.getByTestId('step-back').click();

  // The look: the card stays over its choices, which have most of the screen.
  await page.getByTestId('step-look').click();
  const strip = page.getByTestId('stage-strip');
  await expect(strip).toBeInViewport({ ratio: 1 });
  expect((await strip.boundingBox())!.height).toBeLessThan(745 * 0.4);
  await page.getByTestId('cover-office').click();
  await expect(strip.locator('img[src$="/covers/office.jpg"]').first()).toBeVisible();
  // A moment between choices, as a person takes: each is a step to go back through.
  await page.waitForTimeout(600);
  await page.getByTestId('look-buttons').click();
  await page.getByTestId('buttons-pill').click();
  await page.waitForTimeout(600);
  expect(await aside()).toBe(0);
  // Undone from here, a choice at a time.
  await page.getByTestId('look-undo').click();
  await expect(page.getByTestId('buttons-pill')).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('buttons-pill').click();
  // One part of the look goes back to the rest, which saves them all.
  await page.getByTestId('step-done').click();
  expect((await card()).theme.buttons).not.toBe('pill');
  await save();
  await expect(page.getByTestId('steps-done')).toHaveText('3 of 4 done');
  expect(await card()).toMatchObject({ theme: { buttons: 'pill' }, vcardData: { coverImage: expect.stringMatching(/\/covers\/office\.jpg$/) } });

  // Settings are apart, from the menu, with a way back.
  await page.getByTestId('studio-phone-bar').getByRole('button', { name: 'More' }).click();
  await page.getByRole('menuitem', { name: 'Card settings' }).click();
  await expect(page.locator('input[value^="phone-studio"]').first()).toBeVisible();
  await page.getByRole('button', { name: 'Back to the steps' }).click();
  await expect(page.getByTestId('steps')).toBeVisible();

  // Share: a draft goes live, and the sheet to send it opens.
  expect((await card()).isPublished).toBe(false);
  await page.getByTestId('editor-share').click();
  await expect.poll(async () => (await card()).isPublished).toBe(true);
  await expect(page.getByRole('dialog').getByRole('link', { name: /WhatsApp/ }).first()).toBeVisible();
});

// Nothing reaches the card until it is saved, and nothing is lost without being asked about.
test('a step left without saving asks first', async ({ page, account }) => {
  const id = (await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Asked Person', title: 'Owner' } })).data.id;
  const card = async () => (await account.api<CardData>(`/cards/${id}`)).data;
  await signIn(page, account);
  await page.goto(`/cards/${id}`);
  const ask = page.getByTestId('ask-save');

  // Looked at and left: nothing to ask.
  await page.getByTestId('step-info').click();
  await page.getByTestId('step-back').click();
  await expect(page.getByTestId('steps')).toBeVisible();
  await expect(ask).toHaveCount(0);

  // Written and let go: the card, and the field, as they were.
  await page.getByTestId('step-info').click();
  await page.getByLabel('Job title').fill('Half a wo');
  await expect(page.getByTestId('card-stage')).toContainText('Half a wo');
  await page.waitForTimeout(1200);
  expect((await card()).vcardData.title).toBe('Owner');
  await page.getByTestId('step-back').click();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Job title')).toHaveValue('Half a wo');
  await page.getByTestId('step-back').click();
  await page.getByTestId('ask-discard').click();
  await expect(page.getByTestId('step-info')).toContainText('Asked Person · Owner');
  await expect(page.getByTestId('card-stage')).toContainText('Owner');
  expect((await card()).vcardData.title).toBe('Owner');

  // The browser's Back asks as well, and keeps it when told to.
  await page.getByTestId('step-about').click();
  await page.getByRole('textbox').fill('I make brand identities.');
  await page.goBack();
  await page.getByTestId('ask-keep').click();
  await expect(page.getByTestId('step-about')).toContainText('I make brand identities.');
  expect((await card()).sections.find((s) => s.type === 'BIO')?.content.body).toBe('I make brand identities.');

  // A price list typed and not added line by line is saved too.
  await page.getByTestId('step-MENU').click();
  await page.getByTestId('menu-bulk').fill('Consultation 500\nOne room 3000');
  await page.getByTestId('step-save').click();
  await expect(page.getByTestId('step-MENU')).toContainText('2 on the card');

  // Without a connection it waits on this device, said at the top, and goes out once there is one.
  await page.getByTestId('step-info').click();
  await page.getByLabel('Company').fill('Nile Homes');
  await page.context().setOffline(true);
  await page.getByTestId('step-save').click();
  await expect(page.getByTestId('steps')).toBeVisible();
  await expect(page.getByTestId('card-stage')).toContainText('Nile Homes');
  await page.context().setOffline(false);
  await expect.poll(async () => (await card()).vcardData.company).toBe('Nile Homes');

  // Refused: said, with what was written still there to send again.
  await page.getByTestId('step-info').click();
  await page.getByLabel('Company').fill('Nile Homes Group');
  let refuse = true;
  await page.route(/\/api\/cards\/[^/]+$/, (route) => (refuse && route.request().method() === 'PATCH' ? route.fulfill({ status: 400, json: { statusCode: 400, message: 'No' } }) : route.continue()));
  await page.getByTestId('step-save').click();
  await expect(page.getByRole('alert').filter({ hasText: 'No' })).toBeVisible();
  await expect(page.getByLabel('Company')).toHaveValue('Nile Homes Group');
  refuse = false;
  await page.getByTestId('step-save').click();
  await expect(page.getByTestId('steps')).toBeVisible();
  expect((await card()).vcardData.company).toBe('Nile Homes Group');

  // Meeting times save themselves, even when left at once.
  await page.getByTestId('step-meetings').click();
  await page.getByRole('button', { name: 'Sat', exact: true }).click();
  await page.getByTestId('step-done').click();
  await expect(page.getByTestId('step-meetings')).toContainText('Open for booking');
  await expect.poll(async () => ((await card()).theme.availability as { days: number[] } | undefined)?.days).toContain(6);

  // Closed in the middle: what was written goes to the card rather than nowhere.
  await page.getByTestId('step-info').click();
  await page.getByLabel('Job title').fill('Managing Director');
  await page.getByRole('link', { name: 'Home', exact: true }).first().click();
  await page.waitForURL(/\/dashboard/);
  await expect.poll(async () => (await card()).vcardData.title).toBe('Managing Director');
});
