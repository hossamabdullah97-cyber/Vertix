import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import type { Page } from '@playwright/test';
import { API, expect, publishedCard, signIn, test, WEB } from './support';

const DB = (process.env.DATABASE_URL ?? 'postgresql://vertex:vertex@localhost:5432/vertex_connect').split('?')[0]!;
const sql = (q: string) => execFileSync('psql', [DB, '-tAc', q]).toString().trim();
const uids: string[] = [];

/** A chip the platform admin registered, as the admin console would. */
function registeredChip(): string {
  const uid = randomBytes(7).toString('hex').toUpperCase().match(/../g)!.join(':');
  sql(`INSERT INTO nfc_chips (id, uid, status, "updatedAt") VALUES ('e2e${uid.replace(/:/g, '')}', '${uid}', 'AVAILABLE', now())`);
  uids.push(uid);
  return uid;
}
test.afterAll(() => {
  for (const uid of uids) sql(`DELETE FROM nfc_chips WHERE uid = '${uid}'`);
});

/** Android Chrome's NFC, stood in for: `tap` holds a chip to the phone, and what is written stays on it. */
async function withNfc(page: Page) {
  await page.addInitScript(() => {
    const chips: Record<string, string> = {};
    const w = window as unknown as Record<string, unknown>;
    w.nfc = { refuse: '', moves: 0, chips };
    let listening: EventTarget | null = null;
    let near = '';
    w.NDEFReader = class extends EventTarget {
      async scan() {
        const { refuse } = w.nfc as { refuse: string };
        if (refuse) throw Object.assign(new Error('no'), { name: refuse });
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        listening = this;
      }
      async write(m: { records: { data: string }[] }) {
        const n = w.nfc as { moves: number };
        if (n.moves > 0) {
          n.moves -= 1;
          throw Object.assign(new Error('moved'), { name: 'NetworkError' });
        }
        chips[near] = m.records[0]!.data;
      }
    };
    w.tap = (serial: string | null) => {
      if (!serial) return listening?.dispatchEvent(new Event('readingerror'));
      near = serial;
      const url = chips[serial];
      const records = url ? [{ recordType: 'url', data: new DataView(new TextEncoder().encode(url).buffer), encoding: null }] : [];
      listening?.dispatchEvent(Object.assign(new Event('reading'), { serialNumber: serial.toLowerCase(), message: { records } }));
    };
  });
}
const tap = (page: Page, serial: string | null) => page.evaluate((s) => (window as unknown as { tap: (s: string | null) => void }).tap(s), serial);
const nfc = (page: Page, set: Record<string, unknown>) => page.evaluate((v) => Object.assign((window as unknown as { nfc: object }).nfc, v), set);

test('linking a chip says what is happening at every step, and carries on after a bad read or a card moved away', async ({ page, account }) => {
  const card = await publishedCard(account, 'Mona Adel');
  const uid = registeredChip();
  await withNfc(page);
  await signIn(page, account);
  await page.goto(`/tags?add=1&card=${card.id}`);
  const stage = page.getByTestId('chip-stage');
  await expect(stage).toContainText('Link your NFC card');

  // Not allowed: said, with the way to allow it, and tried again from there.
  await nfc(page, { refuse: 'NotAllowedError' });
  await stage.getByRole('button', { name: 'Start' }).click();
  await expect(stage).toContainText('NFC isn’t allowed');
  await nfc(page, { refuse: '' });
  await stage.getByRole('button', { name: 'Try again' }).click();
  await expect(stage).toContainText('Hold the card to the back of your phone');

  // Felt but not read.
  await tap(page, null);
  await expect(stage).toContainText('It couldn’t be read');
  await expect(stage).toHaveAttribute('data-mood', 'bad');

  // Read, linked, and gone before its address was written.
  await nfc(page, { moves: 1 });
  await tap(page, uid);
  await expect(stage).toContainText('Card read');
  await expect(stage).toContainText('One more time');
  await tap(page, uid);
  await expect(stage).toContainText('Your card works');
  await expect(stage).toContainText('Mona Adel');
  expect(await page.evaluate((u) => (window as unknown as { nfc: { chips: Record<string, string> } }).nfc.chips[u], uid)).toBe(`${WEB}/t/${uid.replace(/:/g, '')}`);
  const tags = (await account.api<{ uid: string; cardId: string; status: string }[]>('/nfc/tags')).data;
  expect(tags).toEqual([expect.objectContaining({ uid, cardId: card.id, status: 'ACTIVE' })]);

  // Held once more, it is checked.
  await tap(page, uid);
  await expect(stage).toContainText('Checked, it works');

  // One we never sold: the reason, not silence.
  await tap(page, '04:00:00:00:00:00:01');
  await expect(stage).toContainText('We couldn’t link it');
  await expect(stage).toContainText('not registered with the platform');
});

test('a new chip tapped by any phone leads its holder to link it', async ({ page, account }) => {
  const mona = await publishedCard(account, 'Mona Adel');
  const uid = registeredChip();
  await signIn(page, account);
  await page.goto(`${WEB}/t/${uid.replace(/:/g, '')}`);
  await expect(page.getByRole('heading')).toHaveText('Your NFC card is ready');
  await page.getByRole('link', { name: 'Link it to my card' }).click();
  const stage = page.getByTestId('chip-stage');
  await stage.getByRole('button', { name: 'Link it' }).click();
  await expect(stage).toContainText('Your card works');
  const res = await fetch(`${API}/t/${encodeURIComponent(uid)}/resolve`);
  expect(await res.json()).toMatchObject({ state: 'ok', cardSlug: mona.slug });

});

test('a serial typed in is linked to the only card there is', async ({ page, account }) => {
  await publishedCard(account, 'Mona Adel');
  const uid = registeredChip();
  await signIn(page, account);
  await page.goto('/tags?add=1');
  // No reader on a computer: the page offers the phone, and typing.
  await expect(page.getByTestId('chip-stage')).toContainText('Open this on your phone');
  await page.getByRole('radio', { name: 'Type' }).click();
  await page.getByLabel(/Serial/).fill(uid);
  await page.getByRole('button', { name: 'Link it' }).click();
  await expect(page.getByTestId('chip-stage')).toContainText('Your card works');
  await expect(page.getByTestId('chip-stage')).toContainText('It is linked to Mona Adel');
});

test('in Samsung’s browser the linking goes on in Chrome, with nobody signed in there, and the first page notices', async ({ account, browser }) => {
  const card = await publishedCard(account, 'Mona Adel');
  const uid = registeredChip();
  const samsung = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Linux; Android 15; SAMSUNG SM-S938B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36',
    viewport: { width: 390, height: 800 },
  });
  const page = await samsung.newPage();
  // It has the feature by name and never reads anything.
  await withNfc(page);
  await signIn(page, account);
  await page.goto(`${WEB}/tags?add=1&card=${card.id}`);
  const first = page.getByTestId('chip-stage');
  await expect(first).toContainText('Samsung’s browser can’t read NFC');
  const go = first.getByRole('link', { name: 'Carry on in Chrome' });
  await expect(go).toHaveAttribute('href', /^intent:\/\/.*package=com\.android\.chrome/);
  const path = (await go.getAttribute('href'))!.match(/^intent:\/\/[^/]+(\/[^#]+)#/)![1]!;

  // Chrome, where they never signed in.
  const chrome = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const there = await chrome.newPage();
  await withNfc(there);
  await there.goto(`${WEB}${path}`);
  await expect(there.getByText('For Mona Adel’s card')).toBeVisible();
  const stage = there.getByTestId('chip-stage');
  await stage.getByRole('button', { name: 'Start' }).click();
  await expect(stage).toContainText('Hold the card');
  await tap(there, uid);
  await expect(stage).toContainText('Your card works');
  expect((await account.api<{ uid: string; cardId: string }[]>('/nfc/tags')).data).toEqual([expect.objectContaining({ uid, cardId: card.id })]);
  await expect(first).toContainText('Your card works', { timeout: 12_000 });

  // A link that is no ticket opens nothing.
  await there.goto(`${WEB}/link-chip?k=made-up`);
  await expect(there.getByTestId('chip-stage')).toContainText('This link no longer works');
  await samsung.close();
  await chrome.close();
});
