// Copied from packages/shared/src/app-control.ts by scripts/sync-web.mjs: change it there.
/**
 * The phone app as its owners run it (the admin console's Apps tab): what
 * each platform is told when the app opens. Free of zod: the app carries a
 * copy of this file.
 */
export const APP_PLATFORMS = ['android', 'ios'] as const;
export type AppPlatform = (typeof APP_PLATFORMS)[number];

/** Parts that can be switched off for a while, without a new version. */
export const APP_PARTS = ['scan', 'chips', 'backdrop', 'signature', 'followUps', 'import', 'integrations', 'register'] as const;
export type AppPart = (typeof APP_PARTS)[number];

/** Words in both languages; the app shows its own, or the one there is. */
export interface AppWords {
  en: string;
  ar: string;
}
export const appWords = (w: AppWords, lang: string): string => (lang === 'ar' ? w.ar || w.en : w.en || w.ar);

/** What the app is told each time it opens. */
export interface AppRules {
  /** Versions made before this moment must be updated before going on. */
  minUpdateAt: string | null;
  /** Closed for now, and why. */
  maintenance: AppWords | null;
  /** A line above the pages, until it is dismissed. */
  notice: (AppWords & { id: string; url: string | null }) | null;
  off: AppPart[];
}
export const APP_RULES_NONE: AppRules = { minUpdateAt: null, maintenance: null, notice: null, off: [] };

/** Whether the version running (made at `madeAt`) is older than what is allowed. An unknown one is let through. */
export function mustUpdate(rules: Pick<AppRules, 'minUpdateAt'>, madeAt: string | Date | null | undefined): boolean {
  if (!rules.minUpdateAt || !madeAt) return false;
  return new Date(madeAt).getTime() < new Date(rules.minUpdateAt).getTime();
}

/** Where a notification to everyone can lead, by the website's addresses. */
export const APP_NEWS_PAGES = { cards: '/cards', leads: '/leads', analytics: '/analytics', team: '/team', help: '/help' } as const;
export type AppNewsPage = keyof typeof APP_NEWS_PAGES;

/** The Android install file handed out until the app is in the store; the console can put another link in its place. */
export const ANDROID_APP_FILE = 'https://expo.dev/artifacts/eas/jmw5wnzDfTNHpKAwdf_1iRTGCNjEq7yORtcwNonMd18.apk';
