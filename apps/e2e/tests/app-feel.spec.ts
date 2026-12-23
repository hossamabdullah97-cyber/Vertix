import { devices } from '@playwright/test';
import { expect, publishedCard, signIn, test } from './support';

const { defaultBrowserType: _a, ...PIXEL } = devices['Pixel 7'];
const { defaultBrowserType: _b, ...IPHONE } = devices['iPhone 14'];

test.describe('on an Android phone', () => {
  test.use(PIXEL);

  test('pages move in the way they are reached, and the bars stay still', async ({ page, account }) => {
    const card = await publishedCard(account, 'Motion Person');
    await signIn(page, account);
    const main = page.locator('#main');
    const bar = page.getByRole('navigation', { name: 'Main sections' });
    // The first page is simply there.
    await page.goto('/dashboard');
    await expect(main).not.toHaveClass(/v-page-/);
    await bar.getByRole('link', { name: 'Cards' }).click();
    await page.waitForURL(/\/cards/);
    await expect(main).toHaveClass(/v-page-fade/);
    await page.locator(`a[href*="/cards/${card.id}"]`).first().click();
    await page.waitForURL(/\/cards\/[^/?]+/);
    await expect(main).toHaveClass(/v-page-forward/);
    await page.goBack();
    await expect(page).toHaveURL(/\/cards(\?|$)/);
    await expect(main).toHaveClass(/v-page-back/);
    // Once in, nothing of it is left: a transform would hold the page's fixed parts.
    await expect.poll(() => main.evaluate((e) => getComputedStyle(e).transform)).toBe('none');
  });

  test('the browser’s offer to install waits for Home, is used once, and is not asked again', async ({ page, account }) => {
    await page.addInitScript(() => {
      // As Chrome makes it, soon after a page loads.
      addEventListener('load', () => {
        if ((window as any).__asked) return;
        const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
          prompt: () => {
            (window as any).__asked = true;
            return Promise.resolve();
          },
          userChoice: Promise.resolve({ outcome: 'dismissed' }),
        });
        dispatchEvent(e);
      });
      localStorage.setItem('vertex_push_prompt', '1');
    });
    await publishedCard(account, 'Install Person');
    await signIn(page, account);
    const invite = page.getByTestId('install-invite');
    await expect(invite).toBeVisible();
    await invite.getByRole('button', { name: 'Add to home screen' }).click();
    expect(await page.evaluate(() => (window as any).__asked)).toBe(true);
    await expect(invite).toBeHidden();
    await page.reload();
    await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
    await expect(invite).toBeHidden();
  });
});

test.describe('on an iPhone', () => {
  test.use(IPHONE);

  test('a card just made is followed by how to keep the app at hand', async ({ page, account }) => {
    const made = await account.api<{ id: string }>('/cards', { body: { templateId: 'swiss-blue' } });
    await signIn(page, account);
    await page.goto(`/cards/${made.data.id}`);
    await page.getByLabel('Full name').fill('iPhone Person');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('textbox', { name: 'Mobile' }).fill('01001234567');
    await page.getByRole('button', { name: 'Create my card' }).click();
    await expect(page.getByRole('heading', { name: /Your card is ready/ })).toBeVisible();
    const invite = page.getByTestId('install-invite');
    await expect(invite).toContainText('Tap Share in your browser');
    await expect(invite).toContainText('Add to Home Screen');
    await invite.getByRole('button', { name: 'Not now' }).click();
    await expect(invite).toBeHidden();
  });
});

test('a computer is not asked', async ({ page, account }) => {
  await publishedCard(account, 'Desk Person');
  await signIn(page, account);
  await expect(page.getByTestId('install-invite')).toHaveCount(0);
});
