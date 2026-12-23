/** Reading and writing chips from the browser: what can go wrong, told apart so each gets its own words. */

/** Where this page is open, as far as chips go. Only Chrome on Android lets a page touch one; `android` is any other browser there. */
export type ChipDevice = 'ready' | 'insecure' | 'iphone' | 'android' | 'computer';

export const isSamsungBrowser = (userAgent: string) => /SamsungBrowser/i.test(userAgent);

/** A link that opens `url` in Chrome from another browser on the same Android phone; the Play Store's Chrome when it has none. */
export function inChrome(url: string): string {
  const u = new URL(url);
  const store = encodeURIComponent('https://play.google.com/store/apps/details?id=com.android.chrome');
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(':', '')};package=com.android.chrome;S.browser_fallback_url=${store};end`;
}

export function chipDevice(w: { isSecureContext: boolean; NDEFReader?: unknown }, n: { userAgent: string; maxTouchPoints?: number }): ChipDevice {
  const android = /Android/i.test(n.userAgent);
  // Samsung Internet reads no chips, whatever it says: listening there would wait for ever.
  if (isSamsungBrowser(n.userAgent)) return 'android';
  if (w.NDEFReader && w.isSecureContext) return 'ready';
  if (android) return w.isSecureContext ? 'android' : 'insecure';
  // An iPad says it is a Mac, but a Mac has no touch screen.
  if (/iPhone|iPad|iPod/i.test(n.userAgent) || (/Macintosh/.test(n.userAgent) && (n.maxTouchPoints ?? 0) > 1)) return 'iphone';
  return 'computer';
}

/** Why reading could not start: not allowed, NFC turned off, a phone without it, or something else. */
export type ScanProblem = 'permission' | 'off' | 'none' | 'failed';

export function scanProblem(e: unknown): ScanProblem {
  const name = (e as Error)?.name;
  if (name === 'NotAllowedError') return 'permission';
  if (name === 'NotReadableError') return 'off';
  if (name === 'NotSupportedError') return 'none';
  return 'failed';
}

/** The web address a chip carries, if it carries one. */
export function urlOnChip(message: NDEFMessage | null | undefined): string | null {
  for (const r of message?.records ?? []) {
    if ((r.recordType === 'url' || r.recordType === 'absolute-url') && r.data) {
      try {
        return new TextDecoder(r.encoding || 'utf-8').decode(r.data);
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** Two spellings of one address: a chip may hold it with another case or a last slash. */
export const sameUrl = (a: string | null, b: string) => !!a && a.replace(/\/+$/, '').toLowerCase() === b.replace(/\/+$/, '').toLowerCase();

/** A short buzz, felt while the eyes are on the card rather than the screen. iPhone has none. */
export function buzz(kind: 'read' | 'done' | 'bad') {
  try {
    navigator.vibrate?.(kind === 'read' ? 40 : kind === 'done' ? [60, 60, 120] : [200, 80, 200]);
  } catch {
    // not allowed here
  }
}
