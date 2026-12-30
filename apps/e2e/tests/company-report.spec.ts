import { execFileSync } from 'node:child_process';
import { call, closeAccount, confirmEmail, expect, newAccount, publishedCard, signIn, test } from './support';

const DB = (process.env.DATABASE_URL ?? 'postgresql://vertex:vertex@localhost:5432/vertex_connect').split('?')[0]!;
const sql = (q: string) => execFileSync('psql', [DB, '-At', '-c', q]).toString().trim();

test('the company report: who is waiting, why a deal was lost, and what an event brought back', async ({ page, account }) => {
  test.setTimeout(120_000);
  confirmEmail(account);
  const rep = await newAccount('Karim Rep');
  confirmEmail(rep);
  sql(`INSERT INTO memberships (id, "userId", "orgId", role, status, "updatedAt") VALUES ('m${rep.userId}', '${rep.userId}', '${account.orgId}', 'EMPLOYEE', 'ACTIVE', now())`);
  const card = await publishedCard(account, 'Hana Report');
  // Each from a phone of their own, as in life: without one they all count against this address's hourly limit, which the other tests share.
  for (const [i, name] of ['Mona Waiting', 'Hany Price', 'Laila Won'].entries())
    expect((await call('/leads/capture', { body: { slug: card.slug, name, phone: `0100111222${i}`, visitorId: `report-${account.orgId}-${i}` } })).status).toBe(201);
  const stage = (n: string) => sql(`SELECT id FROM pipeline_stages WHERE "orgId" = '${account.orgId}' AND name = '${n}'`);
  const lead = (n: string) => sql(`SELECT id FROM leads WHERE "orgId" = '${account.orgId}' AND name = '${n}'`);
  sql(`UPDATE leads SET "assignedTo" = '${rep.userId}', "createdAt" = now() - interval '3 days 2 hours' WHERE id = '${lead('Mona Waiting')}'`);
  await account.api(`/leads/${lead('Laila Won')}/contact`, { method: 'POST', body: { channel: 'CALL' } });
  await account.api(`/leads/${lead('Laila Won')}`, { method: 'PATCH', body: { stageId: stage('Won'), value: 90_000 } });
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  expect((await account.api('/orgs/occasions', { body: { name: 'Cairo Expo', startsOn: day(-1), endsOn: day(1) } })).status).toBe(201);

  await signIn(page, account);
  // Losing a deal asks why; the answer stays on the lead.
  await page.goto(`/leads?lead=${lead('Hany Price')}`);
  await page.getByRole('radiogroup', { name: 'Stage' }).getByRole('radio', { name: 'Lost' }).click();
  const why = page.getByRole('dialog', { name: 'Why did the deal not happen?' });
  await why.getByRole('radio', { name: 'Price' }).click();
  await expect(page.getByTestId('lead-lost-reason')).toContainText('Price');
  await expect.poll(() => sql(`SELECT "lostReason" FROM leads WHERE id = '${lead('Hany Price')}'`)).toBe('PRICE');

  // Whoever runs the team lands on the report.
  await page.goto('/analytics');
  await expect(page.getByRole('tab', { name: 'Company report' })).toHaveAttribute('aria-selected', 'true');
  const tiles = page.getByTestId('report-tiles');
  await expect(tiles).toContainText('EGP 90,000');
  await expect(tiles).toContainText('of 2 deals that ended');
  await expect(page.getByTestId('report-lost')).toContainText('Price');
  const todo = page.getByTestId('report-todo');
  await expect(todo).toContainText('lead has waited more than two days');
  await expect(todo).toContainText(/With .?Karim Rep/);

  // The people behind the number, and a nudge to whoever has them.
  await todo.getByRole('button', { name: 'Show leads' }).click();
  await expect(page.getByTestId('report-people')).toContainText('Mona Waiting');
  await expect(page.getByTestId('report-people')).toContainText('3 days');
  await page.getByRole('button', { name: 'Remind the team now' }).click();
  await expect(page.getByRole('status')).toContainText('1 person reminded.');
  expect(sql(`SELECT "userId" || ' ' || (metadata->>'count') FROM notifications WHERE "orgId" = '${account.orgId}' AND type = 'leads.waiting'`)).toBe(`${rep.userId} 1`);
  await page.keyboard.press('Escape');

  // The event's cost, and what each pound brought back.
  await todo.getByRole('button', { name: 'Add the cost' }).click();
  await page.getByLabel('The whole cost').fill('45,000');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const expo = page.getByTestId('report-occasion');
  await expect(expo).toContainText('2pounds back for each pound spent');

  // The same on paper, under the company's name.
  await page.getByRole('link', { name: 'PDF' }).click();
  const doc = page.getByTestId('report-doc');
  await expect(doc.getByRole('heading', { level: 1 })).toHaveText('E2E Owner Co');
  await expect(doc).toContainText('The company won 1 deal worth EGP 90,000.');
  await expect(doc).toContainText('1 lead has waited more than two days');

  // A member has neither the report nor what the event cost.
  const mine = { token: rep.token, orgId: account.orgId };
  expect((await call('/reports/company', mine)).status).toBe(403);
  expect((await call<{ name: string; cost?: number }[]>('/orgs/occasions', mine)).data[0]).not.toHaveProperty('cost');
  await closeAccount(rep);
});

test('a team with no leads yet starts with the overview', async ({ page, account }) => {
  await signIn(page, account);
  await page.goto('/analytics');
  await expect(page.getByTestId('stats-days')).toBeVisible();
  await page.getByRole('tab', { name: 'Company report' }).click();
  await expect(page.getByText('The report starts with your first lead')).toBeVisible();
});
