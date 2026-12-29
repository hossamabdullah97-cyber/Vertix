// Copied from apps/web/lib/backdrop.ts by scripts/sync-web.mjs: change it there.
import { previewVersion } from './card-preview';
import type { ProfileData } from './profile';

/**
 * What stands behind someone in a video call: their name and work on one side,
 * their card's code on the other, room for them in the middle. Drawn by the
 * card's own address (app/c/[slug]/backdrop), so the website, the app and the
 * file on a computer are the same picture.
 */
export const BACKDROP_STYLES = ['color', 'light', 'dark', 'photo'] as const;
export type BackdropStyle = (typeof BACKDROP_STYLES)[number];
/** What may be left out; the name and the code are what it is for. */
export const BACKDROP_PARTS = ['logo', 'job', 'link'] as const;
export type BackdropPart = (typeof BACKDROP_PARTS)[number];

export interface BackdropOptions {
  style: BackdropStyle;
  hide: BackdropPart[];
  /** The code where the name usually is, for whoever sits to one side. */
  swap: boolean;
}
export const BACKDROP_DEFAULT: BackdropOptions = { style: 'color', hide: [], swap: false };

/** Every video call shows 16:9; this is the most any of them takes. */
export const BACKDROP_SIZE = { width: 1920, height: 1080 } as const;

const known = <T extends string>(list: readonly T[], v: unknown): v is T => list.includes(v as T);

/** What was kept from another day, or came in an address: only what is known of it. */
export function backdropOptions(from: { style?: unknown; hide?: unknown; swap?: unknown } | null | undefined): BackdropOptions {
  const hide = Array.isArray(from?.hide) ? from.hide : typeof from?.hide === 'string' ? from.hide.split(',') : [];
  return {
    style: known(BACKDROP_STYLES, from?.style) ? from.style : BACKDROP_DEFAULT.style,
    hide: BACKDROP_PARTS.filter((p) => hide.includes(p)),
    swap: from?.swap === true || from?.swap === '1',
  };
}

export function readBackdropOptions(kept: string | null | undefined): BackdropOptions {
  try {
    return backdropOptions(JSON.parse(kept || '{}'));
  } catch {
    return BACKDROP_DEFAULT;
  }
}

/** The picture's address on the website. `v` is anything that changes when the card does, so a new one is asked for. */
export function backdropPath(slug: string, o: BackdropOptions, as: { lang?: string; width?: number; save?: boolean; v?: string } = {}): string {
  const q = new URLSearchParams({ style: o.style });
  if (o.hide.length) q.set('hide', o.hide.join(','));
  if (o.swap) q.set('swap', '1');
  if (as.lang) q.set('lang', as.lang);
  if (as.width) q.set('w', String(as.width));
  if (as.v) q.set('v', as.v);
  if (as.save) q.set('save', '1');
  return `/c/${encodeURIComponent(slug)}/backdrop?${q}`;
}

/** What is written under the code, in the card's language. */
export const BACKDROP_CTA = { en: 'Scan to save my contact', ar: 'امسح لحفظ بياناتي' } as const;

/** Someone in front of it, in the middle, over the picture's own measure: to see what they would hide. */
export const BACKDROP_PERSON = 'M960 330c-104 0-172 82-172 196 0 78 34 152 84 194v52c0 20-12 36-32 44-122 44-262 88-310 264h860c-48-176-188-220-310-264-20-8-32-24-32-44v-52c50-42 84-116 84-194 0-114-68-196-172-196z';

/** The looks this card can have: a cover photo is behind it only when there is one. */
export const backdropStyles = (p: Pick<ProfileData, 'coverImage'>): BackdropStyle[] => BACKDROP_STYLES.filter((s) => s !== 'photo' || !!p.coverImage);

/** Another one whenever anything it shows changes, for `v` above. */
export const backdropVersion = (p: ProfileData): string => [previewVersion(p), p.qr.ink, p.qr.dots].join('-');
