/**
 * The few looks offered where a first card is made: on the home page, to try,
 * and in the quick start. The full list is under Design in the Studio.
 */
export type Look = { key: string; id: string; accent: string; mode: 'light' | 'dark'; from?: 'card' | 'logo' | 'workspace' };
export const LOOKS: Look[] = [
  { key: 'swiss-blue', id: 'swiss-blue', accent: '#2563eb', mode: 'light' },
  { key: 'swiss-green', id: 'swiss-green', accent: '#15803d', mode: 'light' },
  { key: 'swiss-violet', id: 'swiss-violet', accent: '#7c3aed', mode: 'light' },
  { key: 'noir-blue', id: 'noir-blue', accent: '#60a5fa', mode: 'dark' },
  { key: 'noir-amber', id: 'noir-amber', accent: '#fbbf24', mode: 'dark' },
  { key: 'carbon', id: 'carbon', accent: '#ffffff', mode: 'dark' },
];

export const isArabic = (s: string) => /[؀-ۿ]/.test(s);

/**
 * The card a visitor tried on the home page, kept in their own browser so
 * signing up carries on with it instead of asking again. For a day at most:
 * it is for the person who just typed it, not whoever uses the browser next.
 */
export type TriedCard = { name: string; title: string; look: string };
const KEY = 'vertex_tried_card';
const KEEP_MS = 24 * 3600_000;
const MAX = 80;

export function keepTriedCard(card: TriedCard) {
  try {
    if (!card.name.trim() && !card.title.trim() && card.look === LOOKS[0].key) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ ...card, at: Date.now() }));
  } catch {
    /* no storage: sign-up starts empty, as it did */
  }
}

export function triedCard(now = Date.now()): TriedCard | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as (TriedCard & { at: number }) | null;
    if (!v || typeof v.at !== 'number' || now - v.at > KEEP_MS || now < v.at) return null;
    const text = (s: unknown) => (typeof s === 'string' ? s.trim().slice(0, MAX) : '');
    return { name: text(v.name), title: text(v.title), look: LOOKS.some((l) => l.key === v.look) ? v.look : LOOKS[0].key };
  } catch {
    return null;
  }
}

export function forgetTriedCard() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing was kept */
  }
}
