import { readyCoverUrl, type ReadyCover } from './covers';

/**
 * The few looks offered where a card is first tried, on the home page: a
 * cover photo or a plain colour, the same two choices the first steps offer
 * (see lib/covers.ts), where every photo and colour is.
 */
export type TryLook = { key: string; accent: string; photo?: ReadyCover };
export const LOOKS: TryLook[] = [
  { key: 'towers', accent: '#1557e6', photo: 'towers' },
  { key: 'dining', accent: '#a33a17', photo: 'dining' },
  { key: 'home', accent: '#1f3d36', photo: 'home' },
  { key: 'blue', accent: '#1557e6' },
  { key: 'green', accent: '#1f3d36' },
  { key: 'wine', accent: '#5a1f2e' },
  { key: 'yellow', accent: '#ffc22e' },
];
export const tryLook = (key: string): TryLook => LOOKS.find((l) => l.key === key) ?? LOOKS[0];
export const lookPhoto = (l: TryLook): string => (l.photo ? readyCoverUrl(l.photo) : '');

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
