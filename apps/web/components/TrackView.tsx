'use client';

import { useEffect } from 'react';
import { markOwn, sendTrack, visitorId } from '@/lib/track';
import { visitSource } from '@/lib/visit-source';

// Once per card per page load. React runs effects twice in development, and a
// remount must not count the same look again.
const counted = new Set<string>();

/** Runs once the page is really in front of someone: not while a browser prepares it ahead, or in a tab nobody has looked at. */
function onceSeen(go: () => void): () => void {
  const doc = document as Document & { prerendering?: boolean };
  const seen = () => !doc.prerendering && document.visibilityState === 'visible';
  if (seen()) {
    go();
    return () => undefined;
  }
  const check = () => {
    if (!seen()) return;
    stop();
    go();
  };
  const stop = () => {
    document.removeEventListener('visibilitychange', check);
    document.removeEventListener('prerenderingchange', check);
  };
  document.addEventListener('visibilitychange', check);
  document.addEventListener('prerenderingchange', check);
  return stop;
}

/**
 * Counts a look at the public card, by this browser's anonymous visitor id.
 * The id is shared with the /t route through a cookie, so the tap that opened
 * this card and the view it led to belong to the same visitor.
 */
export default function TrackView({ slug }: { slug: string }) {
  useEffect(() => {
    // Opened by its owner from the app: this browser is theirs. Out of the
    // address at once, so a link they copy from here counts like any other.
    const url = new URL(location.href);
    if (url.searchParams.has('own')) {
      markOwn(slug);
      url.searchParams.delete('own');
      history.replaceState(history.state, '', url);
    }
    return onceSeen(() => {
      if (counted.has(slug)) return;
      counted.add(slug);
      sendTrack({ slug, type: 'VIEW', visitorId: visitorId(), metadata: visitSource(location, document.referrer) });
    });
  }, [slug]);

  return null;
}
