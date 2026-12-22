import { expect, signIn, test } from './support';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

// On a phone the leads come first: what is above them fits in a couple of
// rows, and search, filters and stages show once there is enough to sort.
test('on a phone the first lead is near the top, one tap from a call', async ({ page, account }) => {
  await account.api('/leads', { body: { name: 'Mona Adel', phone: '01001112223', source: 'manual' } });
  await signIn(page, account);
  await page.goto('/leads');

  const main = page.locator('main');
  const first = main.getByRole('listitem').filter({ hasText: 'Mona Adel' });
  await expect(first).toBeVisible();
  expect((await first.boundingBox())!.y).toBeLessThan(230);
  await expect(first.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute('href', /wa\.me\/201001112223/);
  await expect(main.getByRole('tab')).toHaveCount(2);
  await expect(page.getByPlaceholder(/Filter by name/)).toHaveCount(0);
  await expect(page.getByRole('radiogroup', { name: 'Stages' })).toHaveCount(0);

  // The other views, under More; the one opened takes its place among the tabs.
  await main.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Companies' }).click();
  await expect(main.getByRole('tab', { name: 'Companies' })).toHaveAttribute('aria-selected', 'true');
  await main.getByRole('tab', { name: /^Leads/ }).click();
  await page.getByRole('button', { name: 'Add lead' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('with more leads, search, filters and the stages in use appear', async ({ page, account }) => {
  const stages = (await account.api<{ id: string; name: string }[]>('/leads/stages')).data;
  for (let i = 1; i <= 6; i++) {
    const made = await account.api<{ id: string }>('/leads', { body: { name: `Lead ${i}`, phone: `0100111222${i}`, source: 'manual' } });
    if (i === 1) await account.api(`/leads/${made.data.id}`, { method: 'PATCH', body: { stageId: stages[1].id } });
  }
  await signIn(page, account);
  await page.goto('/leads');
  await expect(page.getByPlaceholder(/Filter by name/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Filters' })).toBeVisible();
  const chips = page.getByRole('radiogroup', { name: 'Stages' }).getByRole('radio');
  await expect(chips).toHaveCount(3);
  await chips.nth(2).click();
  await expect(page.locator('main').getByRole('listitem')).toHaveCount(1);
});

test('the note about leads that look the same stands clear of the tabs', async ({ page, account }) => {
  for (const name of ['Omar One', 'Omar Two']) await account.api('/leads', { body: { name, phone: '01001112223', source: 'manual' } });
  await signIn(page, account);
  await page.goto('/leads');
  const note = page.getByRole('button', { name: 'Review' }).locator('..');
  await expect(note).toBeVisible();
  const [a, b] = [(await note.boundingBox())!, (await page.locator('main').getByRole('tab').first().boundingBox())!];
  expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
});
