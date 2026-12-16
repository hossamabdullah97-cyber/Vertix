'use client';

import { useEffect, useState } from 'react';

/** Below Tailwind's `md`: where the Studio lays itself out for a phone. */
export const PHONE_QUERY = '(max-width: 767px)';

/**
 * Whether the screen is phone-sized, following it as it turns or resizes.
 * False until the page is in the browser, so the first paint is the wide one.
 */
export function useIsPhone(): boolean {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(PHONE_QUERY);
    const update = () => setPhone(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);
  return phone;
}
