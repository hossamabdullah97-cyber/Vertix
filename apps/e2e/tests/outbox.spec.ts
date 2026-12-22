import { expect, signIn, test } from './support';

const CUT = '**/api/tasks/*';

// A change whose connection dropped waits on the device and goes out on the
// next page, whole: it is not given up because the page was opened again.
test('a change cut off by a lost connection is sent after a reload, not dropped', async ({ page, account }) => {
  const task = await account.api<{ id: string }>('/tasks', { body: { title: 'Call Omar back' } });
  const done = async () => (await account.api<{ id: string; completed: boolean }[]>('/tasks')).data.find((x) => x.id === task.data.id)!.completed;
  await signIn(page, account);
  await page.goto('/leads?view=tasks');

  await page.route(CUT, (route) => (route.request().method() === 'PATCH' ? route.abort('connectionreset') : route.continue()));
  await page.locator('main').getByText('Call Omar back').waitFor();
  await page.locator('main').getByRole('checkbox', { name: 'Call Omar back' }).click();
  await expect(page.getByText('1 change waiting to be sent.').filter({ visible: true })).toBeVisible();
  expect(await done()).toBe(false);

  await page.unroute(CUT);
  await page.reload();
  await expect.poll(done).toBe(true);
  await expect(page.getByText(/could not be saved/)).toHaveCount(0);
});

// Nobody edited anything: leaving a page while it was still settling in must
// not end in a line about a change that was not saved.
test('moving on right after signing in says nothing about unsaved changes, and Home loads once', async ({ page, account }) => {
  const asked: string[] = [];
  page.on('request', (r) => r.method() === 'GET' && /\/api\/cards$/.test(r.url()) && asked.push(r.url()));
  // The language the app tells the account on arrival never gets through.
  await page.route('**/api/account/language', (route) => route.abort('connectionreset'));
  await signIn(page, account);
  expect(asked).toHaveLength(1);
  await expect(page).toHaveURL(/[?&]w=/);
  expect(await page.evaluate(() => localStorage.getItem('vertex_outbox'))).toBeNull();
  await page.goto('/leads');
  await expect(page.getByRole('heading', { name: 'Leads' }).first()).toBeVisible();
  await expect(page.getByText(/waiting|saved/i).filter({ visible: true })).toHaveCount(0);
});
