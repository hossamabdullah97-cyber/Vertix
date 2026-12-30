import { expect, signIn, test } from './support';

type CardData = { vcardData: Record<string, string>; actions: { type: string; config: Record<string, unknown> }[] };

/** A paste as a phone or a computer makes it: the clipboard's text, line breaks and all. */
async function paste(page: import('@playwright/test').Page, testId: string, text: string) {
  await page.getByTestId(testId).evaluate((el, value) => {
    const data = new DataTransfer();
    data.setData('text/plain', value);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
}

test('a bio pasted at once becomes all its buttons, after a look at what was found', async ({ page, account }) => {
  const created = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Paste Person' } });
  const id = created.data.id;
  const card = async () => (await account.api<CardData>(`/cards/${id}`)).data;
  // One already there, so the list says so and leaves it unticked.
  await account.api(`/cards/${id}/actions`, { body: { type: 'WEBSITE', config: { url: 'https://instagram.com/paste.person' } } });

  await signIn(page, account);
  await page.goto(`/cards/${id}?tab=apps`);
  await page.getByTestId('apps-add').click();
  await paste(
    page,
    'link-paste',
    `Instagram: instagram.com/paste.person
LinkedIn https://www.linkedin.com/in/paste-person/
Call me on +20 100 111 2223 or paste@person.example.
www.paste-person.com`,
  );

  const found = page.getByTestId('links-many');
  await expect(found).toContainText('What we found (6)');
  await expect(found.getByRole('checkbox')).toHaveCount(6);
  await expect(found.getByRole('checkbox', { checked: true })).toHaveCount(5);
  await expect(found).toContainText('Already on it');
  // The call is not wanted, only WhatsApp.
  await found.getByRole('listitem').filter({ hasText: 'Phone' }).getByRole('checkbox').uncheck();
  await page.getByTestId('links-many-add').click();
  await expect(found).toBeHidden();

  await expect.poll(async () => (await card()).actions.map((a) => a.type)).toEqual(['WEBSITE', 'LINKEDIN', 'WHATSAPP', 'EMAIL', 'WEBSITE']);
  const made = (await card()).actions.map((a) => String(a.config.url ?? a.config.phone ?? a.config.email));
  expect(made[1]).toMatch(/linkedin\.com\/in\/paste-person$/);
  expect(made.slice(2)).toEqual(['+20 100 111 2223', 'paste@person.example', 'https://www.paste-person.com']);
  // As with one button, the number and email go to the saved contact, which had none.
  expect((await card()).vcardData).toMatchObject({ phone: '+20 100 111 2223', email: 'paste@person.example' });
});

test('on a phone, the paste works the same way', async ({ page, account }) => {
  const created = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Phone Paste' } });
  const id = created.data.id;
  await page.setViewportSize({ width: 412, height: 915 });
  await signIn(page, account);
  await page.goto(`/cards/${id}?tab=apps`);
  await page.getByTestId('apps-add').click();
  // Typed or pasted with spaces between: the same.
  await page.getByTestId('link-paste').fill('tiktok.com/@phone.paste facebook.com/phone.paste');
  await page.getByTestId('link-paste').press('Enter');
  await expect(page.getByTestId('links-many')).toContainText('What we found (2)');
  await page.getByTestId('links-many-add').click();
  await expect(page.getByTestId('app-TIKTOK')).toContainText('phone.paste');
  await expect(page.getByTestId('app-FACEBOOK')).toContainText('phone.paste');
});
