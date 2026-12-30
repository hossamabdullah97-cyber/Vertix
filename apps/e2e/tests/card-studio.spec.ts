import { join } from 'node:path';
import { expect, signIn, test } from './support';

type Action = { type: string; isActive: boolean; config: Record<string, unknown> };
type CardData = { vcardData: Record<string, string>; actions: Action[]; sections: { type: string; content: Record<string, unknown> }[] };

test('a button is added in one step, with its value asked for first', async ({ page, account }) => {
  const created = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue' } });
  expect(created.status).toBe(201);
  const id = created.data.id;
  // A card with a name opens in the Studio itself, not the guided start.
  await account.api(`/cards/${id}`, { method: 'PATCH', body: { vcardData: { fullName: 'Studio Person' } } });
  const card = async () => (await account.api<CardData>(`/cards/${id}`)).data;

  await signIn(page, account);
  await page.goto(`/cards/${id}`);

  // Nothing is added until what is written makes sense.
  const dialog = page.getByTestId('composer');
  const save = () => page.getByTestId('composer-submit').click();
  await page.getByTestId('step-apps').click();
  await page.getByTestId('add-WHATSAPP').click();
  await dialog.getByLabel('Phone number').fill('123');
  await save();
  await expect(dialog).toContainText('doesn’t look like a phone number');
  expect((await card()).actions).toHaveLength(0);
  await dialog.getByLabel('Phone number').fill('+20 100 555 0142');
  await save();
  await expect(page.getByTestId('apps-rows')).toContainText('+20 100 555 0142');
  // The number is also the saved contact's, which had none.
  expect((await card()).vcardData.phone).toBe('+20 100 555 0142');
  expect((await card()).actions).toEqual([expect.objectContaining({ type: 'WHATSAPP', config: { phone: '+20 100 555 0142', isQuick: true } })]);
  // Which is then what a call takes, with nothing to write.
  await page.getByTestId('apps-add').click();
  await page.getByTestId('add-CALL').click();
  await expect(page.getByTestId('app-CALL')).toContainText('+20 100 555 0142');

  // A username is put after the site's address, dots and all; it is corrected where it was written.
  const instagram = async () => (await card()).actions.find((a) => String(a.config.url).includes('instagram'));
  await page.getByTestId('apps-add').click();
  await page.getByTestId('add-INSTAGRAM').click();
  await dialog.getByLabel('Username').fill('@studio.person');
  await save();
  await expect(page.getByTestId('app-INSTAGRAM')).toContainText('studio.person');
  expect((await instagram())?.config.url).toBe('https://instagram.com/studio.person');
  const change = () => page.getByRole('button', { name: 'Change Instagram' }).click();
  await change();
  await expect(dialog.getByLabel('Username')).toHaveValue('studio.person');
  await dialog.getByLabel('Username').fill('studio.people');
  await save();
  await expect.poll(async () => (await instagram())?.config.url).toBe('https://instagram.com/studio.people');
  // Hidden and shown again without losing it, among its finer choices.
  for (const [press, shown] of [['Hide from the card', false], ['Show on the card', true]] as const) {
    await change();
    await dialog.getByRole('button', { name: press }).click();
    await expect.poll(async () => (await instagram())?.isActive).toBe(shown);
  }
  // Deleted, it can be brought back.
  await change();
  await page.getByTestId('composer-delete').click();
  await expect.poll(async () => await instagram()).toBeUndefined();
  await page.getByRole('status').filter({ hasText: 'Link removed' }).getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await instagram())?.config.url).toBe('https://instagram.com/studio.people');

  // An app is found by its name too.
  await page.getByTestId('apps-add').click();
  await page.getByTestId('link-paste').fill('tele');
  await expect(page.getByTestId('apps-found').getByTestId('add-TELEGRAM')).toBeVisible();
  // Anything pasted into the one box is recognised: a LinkedIn address opens LinkedIn, username filled in.
  await page.getByTestId('link-paste').fill('https://www.linkedin.com/in/studio-person');
  await page.getByTestId('link-paste').press('Enter');
  await expect(dialog.getByLabel('Username')).toHaveValue('studio-person');
  await dialog.getByRole('button', { name: 'Add to card' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await card()).actions.find((a) => a.type === 'LINKEDIN')?.config.url).toBe('https://linkedin.com/in/studio-person');
  // A number asks which it is.
  await page.getByTestId('apps-add').click();
  await page.getByTestId('link-paste').fill('+20 122 333 4444');
  await page.getByTestId('link-paste').press('Enter');
  await page.getByRole('status').filter({ hasText: 'Add this number as' }).getByRole('button', { name: 'Phone' }).click();
  await expect(dialog.getByLabel('Phone number')).toHaveValue('+20 122 333 4444');
  await dialog.getByRole('button', { name: 'Add to card' }).click();
  await expect.poll(async () => (await card()).actions.filter((a) => a.type === 'CALL').map((a) => a.config.phone)).toEqual(['+20 100 555 0142', '+20 122 333 4444']);
});

type Look = { vcardData: Record<string, string>; theme: Record<string, unknown> };

test('the look is changed with the card in sight, and a ready design keeps what was chosen by hand', async ({ page, account }) => {
  const id = (await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Look Person' } })).data.id;
  await account.api(`/cards/${id}/actions`, { body: { type: 'WHATSAPP', config: { phone: '01001112223', isQuick: true } } });
  const look = async () => (await account.api<Look>(`/cards/${id}`)).data;
  await signIn(page, account);
  await page.goto(`/cards/${id}`);
  // Each saved as it is chosen here, to follow what each choice does to the card.
  const save = async () => {
    await page.getByTestId('step-save').click();
    await expect(page.getByTestId('steps')).toBeVisible();
  };
  const back = () => page.getByTestId('step-done').click();
  await page.getByTestId('step-look').click();
  await expect(page).toHaveURL(/[?&]tab=look/);

  // Nothing chosen yet: a design changes it all.
  await page.getByTestId('look-ready').click();
  await expect(page.getByTestId('look-keep')).toHaveCount(0);
  await page.getByTestId('design-office').click();
  await expect(page.getByTestId('design-office')).toHaveAttribute('aria-pressed', 'true');
  await back();
  await save();
  expect((await look()).theme).toMatchObject({ accent: '#2B2E33', layout: 'banner', font: 'tajawal' });
  expect((await look()).vcardData.coverImage).toMatch(/\/covers\/office\.jpg$/);

  // A colour by its code and a font are the owner's own, and stay through another design.
  await page.getByTestId('step-look').click();
  await page.getByRole('textbox', { name: 'Main colour: colour code' }).fill('7a1fa2');
  await page.getByTestId('look-colors').click();
  await page.getByTestId('font-messiri').click();
  await back();
  await page.getByTestId('look-ready').click();
  await expect(page.getByTestId('look-keep')).toContainText('Keep my colours and font');
  await page.getByTestId('design-tower').click();
  await back();
  await save();
  expect((await look()).theme).toMatchObject({ layout: 'spotlight', accent: '#7A1FA2', font: 'messiri', own: ['colors', 'font'] });
  // Unless they would rather have the design whole.
  await page.getByTestId('step-look').click();
  await page.getByTestId('look-ready').click();
  await page.getByRole('switch', { name: 'Keep my colours and font' }).click();
  await page.getByTestId('design-tower').click();
  const stage = page.getByTestId('card-stage').first().locator('[data-card-dir]').first();
  const accent = () => stage.evaluate((e) => getComputedStyle(e).getPropertyValue('--p-accent').trim().toUpperCase());
  await expect.poll(accent).toBe('#1557E6');
  // And back again, before anything is saved.
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Undo', exact: true }).first().click();
  await expect.poll(accent).toBe('#7A1FA2');
  await back();

  // Its finer parts, each on a page of its own: the cover, how the apps show, the first button.
  await page.getByTestId('look-cover').click();
  await page.getByTestId('pattern-waves').click();
  await back();
  await page.getByTestId('look-apps').click();
  await page.getByTestId('links-large').click();
  await back();
  await page.getByTestId('look-buttons').click();
  await expect(page.getByTestId('main-booking')).toHaveCount(0);
  await page.getByTestId('main-whatsapp').click();
  await back();
  await save();
  expect(await look()).toMatchObject({ theme: { cover: 'waves', links: 'large', cta: 'whatsapp', accent: '#7A1FA2', bg: null, font: 'messiri' }, vcardData: { coverImage: '' } });

  // Visitors get all of it.
  await account.api(`/cards/${id}`, { method: 'PATCH', body: { isPublished: true } });
  await page.goto(`/c/${(await account.api<{ slug: string }>(`/cards/${id}`)).data.slug}`);
  await expect(page.getByTestId('card-first')).toHaveText('WhatsApp me');
  await expect(page.getByTestId('card-first')).toHaveAttribute('href', /wa\.me\/201001112223/);
  await expect(page.getByRole('link', { name: 'Save contact' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Exchange' })).toBeVisible();
});

test('a card is deleted from the studio or from its menu in the list, and a photo outlives the disk', async ({ page, account }) => {
  // The free plan holds one card at a time, so each is made when it is needed.
  const make = async (fullName: string) => {
    const created = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue' } });
    expect(created.status, JSON.stringify(created.data)).toBe(201);
    await account.api(`/cards/${created.data.id}`, { method: 'PATCH', body: { vcardData: { fullName } } });
    return created.data.id;
  };
  const gone = async (id: string) => (await account.api(`/cards/${id}`)).status;

  await signIn(page, account);
  const first = await make('First To Go');

  // A photo is uploaded and served from where it is kept (the database here, as in production).
  await page.goto(`/cards/${first}?tab=info`);
  await page.locator('input[type=file]').first().setInputFiles(join(__dirname, '../fixtures/paper-card-qr.png'));
  await page.getByTestId('crop-done').click();
  await expect(page.getByTestId('face-photo').locator('img')).toBeVisible();
  await page.getByTestId('step-save').click();
  await expect.poll(async () => (await account.api<{ vcardData: { avatar?: string } }>(`/cards/${first}`)).data.vcardData.avatar ?? '').toMatch(/\/uploads\/[\w-]+\.png$/);
  const avatar = (await account.api<{ vcardData: { avatar: string } }>(`/cards/${first}`)).data.vcardData.avatar;
  const served = await page.request.get(avatar);
  expect(served.status()).toBe(200);
  expect(served.headers()['content-type']).toBe('image/png');

  // In the studio: its menu, then a confirmation.
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Delete card' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete permanently' }).click();
  await page.waitForURL(/\/cards(\?|$)/);
  await expect.poll(() => gone(first)).toBe(404);

  // In the list: the card's own menu, then Delete (with Undo).
  const second = await make('Second To Go');
  await page.goto('/cards');
  const tile = page.locator('article').filter({ hasText: 'Second To Go' });
  await tile.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(tile).toHaveCount(0);
  await expect.poll(() => gone(second)).toBe(404);
});
