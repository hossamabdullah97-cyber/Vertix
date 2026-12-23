import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from './support';

// The phone app draws a few pieces of the site inside its own editor and talks
// to them (apps/web/lib/app-bridge.ts): it hands over what to show, and is told
// what was tapped and how tall the piece is.
type Said = { type: string; part?: string; key?: string; height?: number };

async function openInApp(page: Page, path: string, live: unknown) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((sent) => {
    const said: unknown[] = [];
    Object.assign(window, { said, ReactNativeWebView: { postMessage: (text: string) => said.push(JSON.parse(text)) }, __vertexPreviewPending: sent });
  }, live);
  await page.goto(path);
  return () => page.evaluate(() => (window as unknown as { said: Said[] }).said);
}
const look = (more: object = {}) => ({ accent: '#1557E6', accent2: null, bg: null, mode: 'light', cover: 'solid', coverH: null, coverDim: 0, coverPos: 50, layout: 'classic', panel: 'glass', nameSize: null, photoShape: null, logoTag: false, logo: null, logoMark: null, font: 'modern', links: 'icons', linksPicked: false, mono: false, buttons: 'filled', radius: 1, cta: null, trade: null, gallery: 'grid', menu: 'photos', frame: 'plain', own: [], ...more });
const profile = { slug: 'app-part', name: 'App Person', title: 'Owner', company: '', about: '', avatar: '', coverImage: '', accent: '#1557E6', mode: 'light', coverStyle: 'solid', layout: 'classic', linkStyle: 'icons', font: 'modern', circle: false, look: look(), trade: null, lang: 'en', langs: ['en'], greeting: '', meta: {}, actions: [], sections: [], paymentLinks: [], verified: false, brand: null, wallet: { apple: false, google: false }, privacyUrl: null, profileName: null };

test('the app’s editor shows the card as it is typed, and hears which part was tapped', async ({ page }) => {
  const card = { id: 'x', slug: 'app-part', templateId: 'swiss-blue', theme: { accent: '#1557E6' }, vcardData: { fullName: 'App Person', title: 'Owner' }, isPublished: false, sections: [], actions: [{ id: 'wa', type: 'WHATSAPP', order: 0, isActive: true, config: { phone: '01001112223' } }] };
  const said = await openInApp(page, '/preview/x?live=1&edit=1', { card, paymentLinks: [], asIs: true });
  await expect(page.getByRole('heading', { name: 'App Person' })).toBeVisible();
  await page.evaluate((c) => (window as unknown as { __vertexPreview: (l: unknown) => void }).__vertexPreview({ card: { ...c, vcardData: { fullName: 'Typed Person' } } }), card);
  await expect(page.getByRole('heading', { name: 'Typed Person' })).toBeVisible();
  await page.locator('[data-edit="action:wa"]').click();
  expect(await said()).toContainEqual({ type: 'edit', part: 'action:wa' });
});

test('the app’s editor offers looks drawn with the card, and hears which was picked', async ({ page }) => {
  const said = await openInApp(page, '/preview/x/looks', {
    profile,
    choices: [
      { key: 'one', name: 'One', look: look(), coverImage: '' },
      { key: 'two', name: 'Two', look: look({ layout: 'centered' }), coverImage: '' },
    ],
    on: 'one',
    colors: { page: '#ffffff', ink: '#14171c' },
  });
  await expect(page.getByTestId('look-one')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('App Person').first()).toBeAttached();
  await page.getByTestId('look-two').click();
  const messages = await said();
  expect(messages).toContainEqual({ type: 'pick', key: 'two' });
  expect(messages.some((m) => m.type === 'height' && m.height! > 150)).toBe(true);
});

test('the app’s editor shows a section as the card will', async ({ page }) => {
  const said = await openInApp(page, '/preview/x/work', { profile, type: 'MENU', content: { items: [{ id: 'a', name: 'Tea', price: '25' }] } });
  await expect(page.getByTestId('work-in-app')).toContainText('Tea');
  expect((await said()).some((m) => m.type === 'height' && m.height! > 40)).toBe(true);
});

test('the app’s scan has a paper card read out of sight, and is given who is on it', async ({ page }) => {
  const photo = `data:image/png;base64,${readFileSync(join(__dirname, '../fixtures/paper-card-qr.png')).toString('base64')}`;
  const said = await openInApp(page, '/preview/reader', { photo });
  await expect.poll(async () => (await said()).find((m) => m.type === 'read'), { timeout: 20_000 }).toMatchObject({ type: 'read', result: { ok: true, by: 'qr', contact: { name: expect.any(String) } } });
});
