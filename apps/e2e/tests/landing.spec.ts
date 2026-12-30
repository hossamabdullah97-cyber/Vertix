import { randomBytes } from 'node:crypto';
import { expect, test } from './support';

const PASSWORD = 'e2e-Password-123';

test.describe('the home page on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('is short, and nothing runs off to the side', async ({ page }) => {
    await page.goto('/');
    const screens = await page.evaluate(() => document.documentElement.scrollHeight / window.innerHeight);
    expect(screens).toBeLessThan(6.2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    // Someone with an account signs in from the first screen.
    const signIn = page.locator('main').getByRole('link', { name: 'Sign in' });
    expect((await signIn.boundingBox())!.y).toBeLessThan(844 - 20);
    // Every plan in one short list.
    await expect(page.locator('#pricing').getByRole('listitem').filter({ visible: true })).toHaveCount(5);
  });

  test('a card is tried with one’s own name, and sign-up carries on with it', async ({ page }) => {
    const email = `e2e-tried-${randomBytes(4).toString('hex')}@example.test`;
    await page.goto('/');
    const card = page.getByRole('figure');
    await expect(card).toContainText('Mariam Khaled');
    const tryIt = page.getByTestId('try-card');
    await tryIt.getByLabel('Your name').fill('Hoda Samir');
    await tryIt.getByLabel('Your job').fill('Architect');
    await tryIt.getByRole('radio', { name: 'Green', exact: true }).click();
    await expect(card).toContainText('Hoda Samir');
    await expect(card).toContainText('Architect');
    await expect(card).not.toContainText('Mariam Khaled');
    // The card and the fields under it show together on a small phone, its browser's bars counted.
    const fields = (await tryIt.getByLabel('Your name').boundingBox())!;
    expect(fields.y + fields.height).toBeLessThan(620);

    // The card first, with no account: what was tried is on it.
    await page.getByTestId('try-keep').click();
    await expect(page).toHaveURL(/\/start$/);
    await expect(page.getByLabel('Full name')).toHaveValue('Hoda Samir');
    await expect(page.getByLabel('Job title')).toHaveValue('Architect');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    // On a slow connection, and pressed the moment the number is in: the card is still what sign-up saves.
    await page.route(/\/login\?/, async (route) => {
      await new Promise((done) => setTimeout(done, 1200));
      await route.continue();
    });
    await page.getByRole('textbox', { name: 'Mobile' }).fill('01001234567');
    await page.getByRole('button', { name: 'Save my card' }).click();

    // Signing up saves it, and asks for nothing it already says.
    await expect(page).toHaveURL(/mode=register/);
    await expect(page.getByRole('heading', { name: 'Save your card' })).toBeVisible();
    await expect(page.getByTestId('made-card')).toContainText('Hoda Samir');
    await expect(page.getByLabel('Your name')).toHaveCount(0);
    await page.locator('input[autocomplete=email]').fill(email);
    await page.locator('input[type=password]').fill(PASSWORD);
    const made = page.waitForRequest((r) => r.method() === 'PATCH' && /\/api\/cards\/[^/]+$/.test(r.url()) && !!r.postDataJSON()?.theme);
    await page.getByRole('button', { name: 'Save and publish my card' }).click();
    expect((await made).postDataJSON().theme.accent).toBe('#1f3d36');
    await expect(page.getByRole('heading', { name: /Your card is ready/ })).toBeVisible();
    // Used once: the next person on this browser starts with an empty one.
    expect(await page.evaluate(() => localStorage.getItem('vertex_tried_card') ?? localStorage.getItem('vertex_first_card'))).toBeNull();
  });
});
