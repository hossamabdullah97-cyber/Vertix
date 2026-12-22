/**
 * Which way a page comes in on a phone. Going deeper (a list to one card)
 * slides it in from the end, going back from the start, and moving between
 * the bottom bar's places only fades, as a phone app does. Wide screens and
 * people who ask for less motion get none (globals.css).
 */
export type PageMotion = 'forward' | 'back' | 'fade' | null;

const PLACES = ['/dashboard', '/cards', '/leads', '/analytics'];

/** How far in a page is: the bar's places, then what opens from them, then one thing's own page. */
function depth(path: string): number {
  if (PLACES.includes(path)) return 0;
  return path.split('/').filter(Boolean).length;
}

export function motionBetween(from: string | null, to: string): PageMotion {
  // The first page of a visit is simply there: moving it in would only make it later.
  if (!from || from === to) return null;
  const [a, b] = [depth(from), depth(to)];
  return b > a ? 'forward' : b < a ? 'back' : 'fade';
}

let last: string | null = null;
let gesture = false;
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', (e) => {
    // A swipe back already moved the page with the finger; moving it again would look like two pages.
    const drawn = (e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition;
    gesture = drawn ?? /iphone|ipad|ipod/i.test(navigator.userAgent);
  });
}

/** The motion for the page now showing at `path`; asking again for the same page gives none. */
export const pageMotion = (path: string): PageMotion => (gesture ? null : motionBetween(last, path));
export function pageShown(path: string) {
  last = path;
  gesture = false;
}
