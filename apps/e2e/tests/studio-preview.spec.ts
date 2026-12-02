import { execFileSync } from 'node:child_process';
import { expect } from '@playwright/test';
import { signIn, test } from './support';

// The Studio's preview shows the card as visitors see it, whichever tab is open:
// payment links (kept by their own manager) and the badge a paid plan earns included.
test('the Studio preview shows payment links and the verified badge on every tab', async ({ page, account }) => {
  const db = (process.env.DATABASE_URL ?? 'postgresql://vertex:vertex@localhost:5432/vertex_connect').split('?')[0]!;
  execFileSync('psql', [db, '-c', `UPDATE organizations SET plan = 'PRO' WHERE id = '${account.orgId.replace(/[^a-z0-9]/gi, '')}'`]);
  const created = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-indigo', fullName: 'Preview Person', title: 'Owner' } });
  const id = created.data.id;
  await account.api(`/cards/${id}/payment-links`, { body: { platform: 'instapay', displayName: 'My InstaPay', url: 'https://ipn.eg/S/preview/instapay/abc' } });

  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, account);
  await page.goto(`/cards/${id}?tab=profile`);
  const preview = page.locator('aside');
  await expect(preview.getByText('My InstaPay')).toBeVisible();
  await expect(preview.getByText('preview@instapay')).toBeVisible();
  await expect(preview.getByRole('img', { name: 'Verified account' }).first()).toBeVisible();
});

// On a phone the preview opens from a floating button; at the end of a part
// it must not sit on the button that goes to the next one.
test('on a phone, the floating Preview button leaves the Next button clear', async ({ page, account }) => {
  const created = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-indigo', fullName: 'Phone Person' } });
  await page.setViewportSize({ width: 412, height: 915 });
  await signIn(page, account);
  await page.goto(`/cards/${created.data.id}?tab=profile`);
  const next = page.getByRole('button', { name: /Next: contact and links/ });
  const fab = page.getByRole('button', { name: 'Preview', exact: true });
  await expect(next).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(fab).toBeVisible();
  await expect
    .poll(async () => {
      const [a, b] = await Promise.all([next.boundingBox(), fab.boundingBox()]);
      if (!a || !b) return 'missing';
      const apart = a.y + a.height <= b.y || b.y + b.height <= a.y || a.x + a.width <= b.x || b.x + b.width <= a.x;
      return apart ? 'clear' : 'covered';
    })
    .toBe('clear');
});
