// Copied from apps/web/lib/accounts.ts by scripts/sync-web.mjs: change it there.
import { configFor, detectLink, detectMany, inputOf, kindByKey, type LinkKind } from './link-kinds';

/**
 * The networks most cards carry: each is filled by typing the username or
 * pasting the link copied from the app itself, and checked by opening what
 * was entered. The rules for each are here, apart from the screen, so they
 * can be tested.
 */
export const ACCOUNT_KEYS = ['INSTAGRAM', 'FACEBOOK', 'LINKEDIN', 'TIKTOK', 'WEBSITE', 'TWITTER', 'SNAPCHAT', 'YOUTUBE'] as const;
export type AccountKey = (typeof ACCOUNT_KEYS)[number];
export const accountKind = (key: AccountKey): LinkKind => kindByKey(key)!;

/** Why what was typed cannot be right yet; null when it can. */
export type AccountProblem = 'spaces' | 'chars' | 'otherSite' | 'url' | null;

// A username can hold dots ("mona.adel"), so only a scheme, www., or a domain before a slash makes it a link.
export const isLink = (v: string) => /^[a-z][a-z0-9+.-]*:\/\//i.test(v) || /^www\./i.test(v) || /^[^/\s]+\.[^/\s]+\//.test(v);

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
  // A username: letters, numbers, dots, underscores and dashes (an @ in front is dropped),
  // or the path a shared link ends in ("share/1AbC", "profile.php?id=100…").
  return /^@?[\p{L}\p{N}._-]+(\/[\p{L}\p{N}._/-]+|\.php\?id=\d+)?$/u.test(v) ? null : 'chars';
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

/** Whether a kind is one of the networks above, with its rules and its app. */
export const isAccount = (key: string): key is AccountKey => (ACCOUNT_KEYS as readonly string[]).includes(key);

/**
 * What a paste means for one app: its own link out of whatever was copied
 * ("Check out my profile https://…"), down to the username, without the
 * tracking an app adds to it (?igsh=…); anything else as it is.
 */
export function valueFromPaste(kind: LinkKind, text: string): string {
  const v = text.trim();
  const mine = detectMany(v).find((f) => f.kind.key === kind.key);
  if (!mine) return v;
  return inputOf(kind) === 'handle' && !/profile\.php/i.test(mine.value) ? mine.value.replace(/[?#].*$/, '').replace(/\/+$/, '') : mine.value;
}
