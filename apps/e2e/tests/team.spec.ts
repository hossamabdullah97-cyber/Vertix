import { expect, publishedCard, signIn, test } from './support';

test('the team page shows each person’s card, and the way to one look for all of them', async ({ page, account }) => {
  const card = await publishedCard(account, 'Mona Adel');
  await signIn(page, account);
  await page.goto('/team');
  const row = page.getByTestId('person');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Owner');
  await expect(row).toContainText('1 card');

  // Nothing is shared yet; the way to it is the card's own page of the company's look.
  const look = page.getByTestId('team-look');
  await expect(look).toContainText('Each card has its own look');
  await look.getByRole('link', { name: 'Make them the same' }).click();
  await expect(page).toHaveURL(new RegExp(`/cards/${card.id}\\?tab=brand`));
  await page.getByTestId('lock-colors').getByRole('switch').click();
  await expect.poll(async () => (await account.api<{ branding: { team?: { locks: object } } }>('/orgs/current')).data.branding?.team?.locks).toEqual({ colors: true });

  await page.goto('/team');
  await expect(look).toContainText('The same on every card: Colours.');

  // A person opens beside the list.
  await row.getByRole('button').first().click();
  await expect(page.getByRole('dialog')).toContainText('Mona Adel');
});
