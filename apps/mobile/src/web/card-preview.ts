// Copied from apps/web/lib/card-preview.ts by scripts/sync-web.mjs: change it there.
import type { ProfileData } from './profile';

/** Bumped when the picture's design changes, so every card's preview is fetched afresh. */
const DESIGN = 3;

/**
 * A short fingerprint of everything the link preview picture shows. It goes in
 * the picture's address, so a changed name, photo or colour is a new address
 * and messaging apps (which keep a picture per address) fetch the new one.
 */
export function previewVersion(p: Pick<ProfileData, 'name' | 'title' | 'company' | 'avatar' | 'coverImage' | 'accent' | 'mode' | 'circle' | 'lang' | 'verified' | 'brand'>): string {
  const text = JSON.stringify([DESIGN, p.name, p.title, p.company, p.avatar, p.coverImage, p.accent, p.mode, p.circle, p.lang, p.verified, p.brand?.name, p.brand?.logo]);
  // FNV-1a, 32 bits: short, stable, and enough to tell versions of one card apart.
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** The line inviting a tap, in the card's language. */
export const PREVIEW_CTA = { en: 'Tap to save my contact', ar: 'اضغط لحفظ جهة اتصالي' } as const;
