import { execFileSync } from 'node:child_process';
import { call, expect, publishedCard, signIn, test } from './support';

const db = (process.env.DATABASE_URL ?? 'postgresql://vertex:vertex@localhost:5432/vertex_connect').split('?')[0]!;
const sql = (q: string) => execFileSync('psql', [db, '-At', '-c', q]).toString().trim();

/** Puts `n` leads in the workspace straight away, one a minute back from now. */
function fill(orgId: string, n: number) {
  sql(`INSERT INTO leads (id, "orgId", name, phone, source, "createdAt", "updatedAt")
       SELECT 'e2e-' || '${orgId}' || '-' || g, '${orgId}', 'Lead ' || lpad(g::text, 3, '0'), '0100' || lpad(g::text, 7, '0'), 'manual', now() - g * interval '1 minute', now()
       FROM generate_series(1, ${n}) g`);
}

test('leads are read a screen at a time, found by the server, and moved from the panel beside them', async ({ page, account }) => {
  fill(account.orgId!, 75);
  const asked: string[] = [];
  page.on('request', (r) => r.method() === 'GET' && /\/api\/leads(\?|$)/.test(r.url()) && asked.push(r.url()));
  await signIn(page, account);
  await page.goto('/leads');

  const list = page.getByTestId('leads-list');
  const rows = list.getByRole('listitem');
  await expect(rows.first()).toContainText('Lead 001');
  await expect(rows).toHaveCount(30);
  // The next ones come as the end nears, down to the last.
  for (let i = 0; i < 4; i++) {
    await rows.last().scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
  }
  await expect(rows).toHaveCount(75);

  // A lead far down the list is found by its number, whether or not it was on screen.
  await page.getByPlaceholder('Search leads').fill('01000000071');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Lead 071');

  // The first of the list stands open beside it; a stage tapped there moves it.
  const panel = page.getByTestId('lead-panel');
  await expect(panel.getByRole('textbox', { name: 'Name' })).toHaveValue('Lead 071');
  await panel.getByRole('radio', { name: 'Contacted' }).click();
  await expect(rows.first()).toContainText('Contacted');
  await page.getByPlaceholder('Search leads').fill('');
  await expect(page.getByRole('radiogroup', { name: 'Stages' }).getByRole('radio', { name: 'Contacted 1' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'New 74' })).toBeVisible();

  // As a board, each stage has its own count and its own pages.
  await page.getByRole('button', { name: 'Show as a board' }).click();
  const fresh = page.getByRole('region', { name: 'New', exact: true });
  await expect(fresh.getByRole('button', { name: /^Lead / })).toHaveCount(20);
  await fresh.getByRole('button', { name: 'Show 20 more' }).click();
  await expect(fresh.getByRole('button', { name: /^Lead / })).toHaveCount(40);

  // None of it asked for the whole list.
  expect(asked).toEqual([]);
});

test('a reminder set on a lead reaches its owner when it comes', async ({ page, account }) => {
  const lead = await account.api<{ id: string }>('/leads', { body: { name: 'Mona Adel', phone: '01001112223', source: 'manual' } });
  await signIn(page, account);
  await page.goto(`/leads?lead=${lead.data.id}`);
  const panel = page.getByTestId('lead-panel');
  await panel.getByRole('button', { name: 'Tomorrow at 10' }).click();
  await expect(panel.getByRole('checkbox', { name: /Get back to Mona Adel/ })).toBeVisible();

  const task = (await account.api<{ id: string; dueDate: string }[]>('/tasks')).data[0]!;
  expect(new Date(task.dueDate).getTime()).toBeGreaterThan(Date.now());
  // Brought forward to a moment from now, it is sent on time, once, with the way to the lead.
  await account.api(`/tasks/${task.id}`, { method: 'PATCH', body: { dueDate: new Date(Date.now() + 1500).toISOString() } });
  const sent = async () => {
    const d = (await account.api<{ type: string; title: string }[] | { items: { type: string; title: string }[] }>('/notifications')).data;
    return (Array.isArray(d) ? d : d.items).filter((n) => n.type === 'task.due').map((n) => n.title);
  };
  await expect.poll(sent, { timeout: 10_000 }).toEqual(['Get back to Mona Adel']);
  await page.goto('/notifications');
  await page.getByText('Get back to Mona Adel').first().click();
  await expect(page).toHaveURL(new RegExp(`/leads\\?.*lead=${lead.data.id}`));
});

test('the numbers: a bar a day, and each thing people did shows its own', async ({ page, account }) => {
  // One typed in, one a visitor left on the card: two leads, and one of them left their details.
  await account.api('/leads', { body: { name: 'Mona Adel', phone: '01001112223', source: 'manual' } });
  const card = await publishedCard(account, 'Mona Numbers');
  expect((await call('/leads/capture', { body: { slug: card.slug, name: 'Laila Hassan', phone: '01005556667' } })).status).toBe(201);
  await signIn(page, account);
  await page.goto('/analytics?view=overview');
  const days = page.getByTestId('stats-days');
  await expect(days).toContainText('opened your card');
  await page.getByRole('button', { name: /left their details/ }).click();
  await expect(days.getByRole('heading')).toHaveText(/1\s+left their details/);
  await expect(days.getByTestId('day-bars').getByRole('listitem')).toHaveCount(14);
  await page.getByRole('radio', { name: '90 days' }).click();
  await expect(days.getByTestId('day-bars').getByRole('listitem')).toHaveCount(13);
  await page.getByRole('tab', { name: 'Leads' }).click();
  await expect(page.locator('main')).toContainText('2 new leads');
});
