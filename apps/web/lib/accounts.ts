import { configFor, detectLink, kindByKey, type LinkKind } from './link-kinds';

/**
 * The accounts form: one row per network most cards carry, each filled by
 * typing the username, by pasting the link copied from the app itself, or
 * checked by opening what was entered. The rules for each are here, apart
 * from the screen, so they can be tested.
 */
export const ACCOUNT_KEYS = ['INSTAGRAM', 'TIKTOK', 'FACEBOOK', 'LINKEDIN', 'TWITTER', 'SNAPCHAT', 'YOUTUBE', 'WEBSITE'] as const;
export type AccountKey = (typeof ACCOUNT_KEYS)[number];
export const accountKind = (key: AccountKey): LinkKind => kindByKey(key)!;

/** Why what was typed cannot be right yet; null when it can. */
export type AccountProblem = 'spaces' | 'chars' | 'otherSite' | 'url' | null;

// A username can hold dots ("mona.adel"), so only a scheme, www., or a domain before a slash makes it a link.
const isLink = (v: string) => /^[a-z][a-z0-9+.-]*:\/\//i.test(v) || /^www\./i.test(v) || /^[^/\s]+\.[^/\s]+\//.test(v);

/** A copied link without the tracking an app adds to it (?igsh=…, ?_t=…); Facebook's numbered profiles keep their id. */
const untracked = (link: string) => (/profile\.php/i.test(link) ? link : link.replace(/[?#].*$/, ''));

export function accountProblem(key: AccountKey, raw: string): AccountProblem {
  const v = raw.trim();
  if (!v) return null;
  if (/\s/.test(v)) return 'spaces';
  if (key === 'WEBSITE') return /[.:]/.test(v) ? null : 'url';
  if (isLink(v)) {
    // A whole link is fine when it is this network's own.
    const found = detectLink(v);
    return found && 'kind' in found && found.kind.key !== key ? 'otherSite' : null;
  }
  // A username: letters, numbers, dots, underscores and dashes (an @ in front is dropped).
  return /^@?[\p{L}\p{N}._-]+$/u.test(v) ? null : 'chars';
}

/**
 * What a paste puts in a row: the username when the copied link is this
 * network's (as an app's "Copy link" gives it), the text as it is when it
 * is a plain name, or which other network it belongs to.
 */
export function readPasted(key: AccountKey, text: string): { value: string } | { other: LinkKind } | null {
  const v = text.trim();
  if (!v) return null;
  // An app's share text may wrap the link in words ("Check out … https://…"): the link is what counts.
  const link = untracked(v.match(/(?:https?:\/\/|www\.)\S+/i)?.[0] ?? v);
  const found = detectLink(link);
  if (found && 'kind' in found) {
    // The website row takes any link; every other row only its own network's.
    return found.kind.key === key || key === 'WEBSITE' ? { value: found.value } : { other: found.kind };
  }
  return /\s/.test(v) ? null : { value: v.replace(/^@/, '') };
}

/** Where "Check" opens: the profile the row would link to. */
export function checkUrl(key: AccountKey, raw: string): string | null {
  const v = raw.trim();
  if (!v || accountProblem(key, v)) return null;
  const url = configFor(accountKind(key), v).url;
  return typeof url === 'string' ? url : null;
}

/**
 * Where "Don't know it? Open …" goes: the network's own address, which a
 * phone opens in its app. Facebook and LinkedIn go straight to the person's
 * own profile; the others to the app, where it is one tap away.
 */
export const APP_HOME: Partial<Record<AccountKey, string>> = {
  INSTAGRAM: 'https://www.instagram.com/',
  TIKTOK: 'https://www.tiktok.com/',
  FACEBOOK: 'https://www.facebook.com/me',
  LINKEDIN: 'https://www.linkedin.com/in/me',
  TWITTER: 'https://x.com/',
  SNAPCHAT: 'https://www.snapchat.com/',
  YOUTUBE: 'https://www.youtube.com/',
};
