import { expect, signIn, test } from './support';
import type { Account } from './support';
import type { Page } from '@playwright/test';

const APPS = [
  ['WHATSAPP', { phone: '01001112223' }],
  ['WEBSITE', { url: 'https://instagram.com/order.person' }],
  ['WEBSITE', { url: 'https://facebook.com/order.person' }],
  ['EMAIL', { email: 'order@example.test' }],
  ['MAPS', { query: 'Cairo' }],
] as const;

async function cardWithApps(account: Account) {
  const id = (await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue', fullName: 'Order Person' } })).data.id;
  for (const [type, config] of APPS) await account.api(`/cards/${id}/actions`, { body: { type, config } });
  const order = async () =>
    (await account.api<{ actions: { type: string; order: number; config: Record<string, string> }[] }>(`/cards/${id}`)).data.actions
      .sort((a, b) => a.order - b.order)
      .map((a) => a.config.url?.match(/instagram|facebook/)?.[0] ?? a.type);
  return { id, order };
}
const centre = async (page: Page, name: string) => {
  const b = (await page.getByRole('button', { name: `Change ${name}` }).boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

test('an app is dragged to its place with a mouse, and moved without dragging', async ({ page, account }) => {
  const { id, order } = await cardWithApps(account);
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, account);
  await page.goto(`/cards/${id}?tab=apps`);
  const [from, to] = [await centre(page, 'Email'), await centre(page, 'WhatsApp')];
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
  await expect.poll(order).toEqual(['EMAIL', 'WHATSAPP', 'instagram', 'facebook', 'MAPS']);
  // Letting go is not a tap: nothing opened.
  await expect(page.getByTestId('composer')).toHaveCount(0);

  // Opened in the list's place, it is moved with its own two buttons too.
  await page.getByRole('button', { name: 'Change Facebook' }).click();
  await expect(page.getByTestId('apps-on-card')).toBeHidden();
  await page.getByRole('button', { name: 'Move later' }).click();
  await expect.poll(order).toEqual(['EMAIL', 'WHATSAPP', 'instagram', 'MAPS', 'facebook']);
  await expect(page.getByRole('button', { name: 'Move later' })).toBeDisabled();
  await page.getByRole('button', { name: 'Back to your apps' }).click();
  await expect(page.getByTestId('apps-on-card')).toBeVisible();
});

test.describe('with a finger', () => {
  test.use({ viewport: { width: 412, height: 745 }, isMobile: true, hasTouch: true });

  test('an app is held and dragged; a swipe still scrolls, a tap still opens', async ({ page, account }) => {
    const { id, order } = await cardWithApps(account);
    await signIn(page, account);
    await page.goto(`/cards/${id}?tab=apps`);
    await page.getByRole('button', { name: 'Change WhatsApp' }).waitFor();
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
    const swipe = async (a: { x: number; y: number }, b: { x: number; y: number }, held: number) => {
      await touch('touchStart', a);
      await page.waitForTimeout(held);
      for (let i = 1; i <= 10; i++) {
        await touch('touchMove', { x: a.x + ((b.x - a.x) * i) / 10, y: a.y + ((b.y - a.y) * i) / 10 });
        await page.waitForTimeout(16);
      }
      await touch('touchEnd');
    };
    const pane = page.getByTestId('studio-pane');
    const scrolled = () => pane.evaluate((e) => e.scrollTop);

    // Held a moment, it is the app that moves, and the panel stays where it is.
    await swipe(await centre(page, 'WhatsApp'), await centre(page, 'Facebook'), 450);
    await expect.poll(order).toEqual(['instagram', 'facebook', 'WHATSAPP', 'EMAIL', 'MAPS']);
    expect(await scrolled()).toBe(0);
    await expect(page.getByTestId('composer')).toHaveCount(0);

    // Swiped at once, the panel scrolls and nothing moves.
    const at = await centre(page, 'Instagram');
    await swipe(at, { x: at.x, y: at.y - 160 }, 0);
    await expect.poll(scrolled).toBeGreaterThan(40);
    expect(await order()).toEqual(['instagram', 'facebook', 'WHATSAPP', 'EMAIL', 'MAPS']);
    await pane.evaluate((e) => (e.scrollTop = 0));

    // A tap opens it in the same panel. The phone's Back returns to the list, unchanged.
    await page.getByRole('button', { name: 'Change Instagram' }).tap();
    const composer = page.getByTestId('composer');
    await composer.getByLabel('Username').fill('not.saved');
    await page.goBack();
    await expect(composer).toHaveCount(0);
    await expect(page.getByTestId('apps-on-card')).toBeVisible();
    // "Done" saves what was changed, and the list is back; once more puts the panel away.
    await page.getByRole('button', { name: 'Change Instagram' }).tap();
    await expect(composer.getByLabel('Username')).toHaveValue('order.person');
    await composer.getByLabel('Username').fill('order.people');
    await page.getByTestId('studio-done').tap();
    await expect(composer).toHaveCount(0);
    await expect
      .poll(async () => JSON.stringify((await account.api(`/cards/${id}`)).data))
      .toContain('https://instagram.com/order.people');
    await page.getByTestId('studio-done').tap();
    await expect.poll(async () => (await page.getByTestId('studio-sheet').boundingBox())!.height).toBeLessThan(90);
  });
});
