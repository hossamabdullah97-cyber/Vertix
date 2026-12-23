'use client';

import { useEffect, useState } from 'react';

/** Below Tailwind's `md`: where the Studio lays itself out for a phone. */
export const PHONE_QUERY = '(max-width: 767px)';

/**
 * Whether the screen is phone-sized, following it as it turns or resizes.
 * False until the page is in the browser, so the first paint is the wide one.
 */
export function useIsPhone(): boolean {
  return useMediaQuery(PHONE_QUERY);
}

/**
 * Whether a media query matches, following it as the window changes. False
 * until the page is in the browser; or, with `atOnce`, right from the first
 * render, for what is only ever drawn in the browser and would otherwise be
 * laid out twice.
 */
export function useMediaQuery(query: string, atOnce = false): boolean {
  const [on, setOn] = useState(() => atOnce && typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(query);
    const update = () => setOn(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, [query]);
  return on;
}
