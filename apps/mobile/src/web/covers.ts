// Copied from apps/web/lib/covers.ts by scripts/sync-web.mjs: change it there.
import { WEB_BASE } from '@/lib/config';
/**
 * What a cover can be, as offered in the studio and the first steps: a photo
 * or one plain colour. The photos are ready to use for whoever has none of
 * their own yet (from Unsplash, free to use), one per kind of work.
 */
export const READY_COVERS = ['home', 'towers', 'office', 'dining', 'clinic', 'salon', 'gym', 'law', 'desk'] as const;
export type ReadyCover = (typeof READY_COVERS)[number];

/** The whole address: the card is also drawn away from this site (the link's preview picture). */
export const readyCoverUrl = (key: ReadyCover, origin = WEB_BASE) => `${origin}/covers/${key}.jpg`;
/** The small picture its tile shows. */
export const readyCoverThumb = (key: ReadyCover) => `/covers/${key}-s.jpg`;
/** The part of it a sample card shows, for the home page: a third of the size. */
export const readyCoverSample = (key: ReadyCover) => `/covers/${key}-m.webp`;
/** Which ready photo an address is; null for the owner's own. */
export const readyCoverOf = (url: string): ReadyCover | null => {
  const m = /\/covers\/([a-z]+)\.jpg$/.exec(url);
  return READY_COVERS.find((k) => k === m?.[1]) ?? null;
};

/** Eight colours that carry a name well, deep ones first. */
export const CARD_COLORS = ['#1F3D36', '#14284B', '#5A1F2E', '#2B2E33', '#1557E6', '#A33A17', '#FFC22E', '#F2A0C4'] as const;
export const sameColor = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Switching the cover between a photo and a colour. The photo taken off is
 * kept on the card (`coverPhoto`), so choosing "Photo" again puts it back.
 */
export function withCover<T extends Record<string, unknown>>(vcard: T, photo: string): T {
  const next: Record<string, unknown> = { ...vcard, coverImage: photo };
  const had = typeof vcard.coverImage === 'string' ? vcard.coverImage : '';
  if (photo) next.coverPhoto = photo;
  else if (had) next.coverPhoto = had;
  // An upload of the owner's stays offered after a ready photo is tried.
  const own = [photo, had].find((url) => url && !readyCoverOf(url));
  if (own) next.coverOwn = own;
  return next as T;
}
export const keptCover = (vcard: Record<string, unknown>): string => {
  const s = (k: string) => (typeof vcard[k] === 'string' ? (vcard[k] as string) : '');
  return s('coverImage') || s('coverPhoto');
};
