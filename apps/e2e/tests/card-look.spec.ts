import { closeAccount, expect, newAccount, test, type Account } from './support';

/** What a visitor sees: whose card it is, every way to reach them, and keeping the number always at hand. */
test.describe('the public card', () => {
  let a: Account;
  let slug = '';
  test.beforeAll(async () => {
    a = await newAccount('Karim Mansour');
    // As the Studio stored every card before: the old defaults, not choices.
    const theme = { accent: '#1f3d36', mode: 'light', cover: 'gradient', links: 'list', layout: 'classic', lang: 'en' };
    const card = (await a.api('/cards', { body: { templateId: 'swiss-blue', theme } })).data;
    await a.api(`/cards/${card.id}`, { method: 'PATCH', body: { isPublished: true, theme, vcardData: { fullName: 'Karim Mansour', title: 'Sales consultant', company: 'Nile Homes', phone: '01005550123' } } });
    const links: [string, Record<string, string>][] = [
      ['WHATSAPP', { phone: '01005550123' }],
      ['WEBSITE', { url: 'https://instagram.com/nilehomes' }],
      ['WEBSITE', { url: 'https://facebook.com/nilehomes' }],
      ['WEBSITE', { url: 'https://behance.net/nilehomes' }],
      ['LINKEDIN', { url: 'https://linkedin.com/in/karim' }],
    ];
    for (const [type, config] of links) await a.api(`/cards/${card.id}/actions`, { body: { type, config } });
    await a.api(`/cards/${card.id}/sections`, { body: { type: 'SOCIAL', content: { title: 'How we work', body: 'We visit, we measure, we agree.\n'.repeat(40) } } });
    // Asked for last: a card's address can follow the name it is given.
    slug = (await a.api(`/cards/${card.id}`)).data.slug;
  });
  test.afterAll(() => closeAccount(a));

  for (const [name, viewport] of [
    ['a phone', { width: 390, height: 844 }],
    ['a computer', { width: 1280, height: 800 }],
  ] as const) {
    test(`saving the contact is on screen all the way down, on ${name}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(`/c/${slug}`);
      const save = page.getByRole('link', { name: 'Save contact' });
      await expect(save).toBeInViewport({ ratio: 1 });
      await page.evaluate(() => window.scrollTo(0, 500));
      await expect(save).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('button', { name: 'Exchange' })).toBeInViewport({ ratio: 1 });
      // Nothing runs off to the side.
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  }

  test('every way to reach them is its own logo, four in a row, by name', async ({ page }) => {
    // Measured still: the parts rise in as the card opens.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/c/${slug}`);
    await expect(page.getByRole('heading', { name: 'Karim Mansour' })).toBeVisible();
    const panel = page.getByTestId('profile-panel');
    const tops: number[] = [];
    for (const name of ['WhatsApp', 'Instagram', 'Facebook', 'Behance', 'LinkedIn']) {
      const link = panel.getByRole('link', { name });
      await expect(link).toBeVisible();
      tops.push(Math.round((await link.boundingBox())!.y));
    }
    expect(new Set(tops.slice(0, 4)).size).toBe(1);
    expect(tops[4]).toBeGreaterThan(tops[0]!);
  });
});
