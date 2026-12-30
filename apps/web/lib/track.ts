import { API_URL } from '@/lib/api';
import { VISITOR_COOKIE } from '@/lib/tap';

type TrackBody = { slug: string; type: 'VIEW' | 'CLICK' | 'SAVE' | 'SHARE'; visitorId?: string; metadata?: Record<string, unknown> };

/** Events that found no signal, kept on this phone: at most this many, for at most a week. */
const UNSENT = 'vertex_unsent';
const KEEP = 30;
const KEEP_MS = 7 * 24 * 3600_000;
type Kept = { body: TrackBody; at: number };

function unsent(): Kept[] {
  try {
    const list = JSON.parse(localStorage.getItem(UNSENT) ?? '[]') as Kept[];
    return Array.isArray(list) ? list.filter((k) => k?.body?.slug && Date.now() - k.at < KEEP_MS) : [];
  } catch {
    return [];
  }
}
function keep(list: Kept[]) {
  try {
    if (list.length) localStorage.setItem(UNSENT, JSON.stringify(list.slice(-KEEP)));
    else localStorage.removeItem(UNSENT);
  } catch {
    // storage blocked: lost, as it was before
  }
}

let listening = false;
/** Sends what was kept, each with how long ago it happened. The API takes the same act twice as one, so a repeat is harmless. */
async function sendUnsent() {
  const list = unsent();
  if (!list.length) return;
  keep([]);
  for (const k of list) await post(k.body, k.at);
}

async function post(body: TrackBody, at: number): Promise<boolean> {
  let viewer: string | null = null;
  try {
    viewer = localStorage.getItem('vertex_token');
  } catch {
    // storage blocked: counted as anyone else
  }
  const ago = Date.now() - at;
  try {
    await fetch(`${API_URL}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, ...(ago > 1000 ? { ago } : {}), ...(viewer ? { viewer } : {}) }),
      keepalive: true,
    });
    return true;
  } catch {
    keep([...unsent(), { body, at }]);
    if (!listening) {
      listening = true;
      window.addEventListener('online', () => void sendUnsent());
    }
    return false;
  }
}

/** A card opened by its owner to look at it: ?own=1 marks this browser as theirs, for that card. */
const OWN = 'vertex_own';
export function markOwn(slug: string) {
  try {
    localStorage.setItem(OWN, JSON.stringify([...new Set([...own(), slug])].slice(-50)));
  } catch {
    // storage blocked
  }
}
function own(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(OWN) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Sends a card event. When this browser is signed in to the app, its session
 * goes along so the API can leave out the card's own people: an owner opening
 * their card, or a colleague checking it, is not a visitor. It only ever
 * stops an event being counted; it opens nothing. With no signal the event
 * waits on the phone and is sent, with when it happened, once there is one.
 */
export function sendTrack(body: TrackBody) {
  if (own().includes(body.slug)) return;
  void post(body, Date.now()).then((sent) => (sent ? sendUnsent() : undefined));
}

const readCookie = () => document.cookie.match(new RegExp(`(?:^|; )${VISITOR_COOKIE}=([^;]*)`))?.[1];

/**
 * This browser's anonymous visitor id. It lives in a cookie, set by the server
 * when a card is opened (middleware.ts) or a chip tapped (/t), and in storage,
 * so the tap that opened a card, the view it led to and next month's visit are
 * one visitor. Safari forgets within a week what a page writes itself, so the
 * one made here is only for when the server's did not arrive.
 */
export function visitorId(): string {
  let v: string | null | undefined;
  try {
    v = readCookie() || localStorage.getItem(VISITOR_COOKIE);
  } catch {
    v = readCookie();
  }
  if (!v) {
    v = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2);
  }
  try {
    localStorage.setItem(VISITOR_COOKIE, v);
  } catch {
    // private mode: the cookie still carries it
  }
  document.cookie = `${VISITOR_COOKIE}=${v}; path=/; max-age=31536000; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`;
  return v;
}

let claimed = false;

/**
 * Tells the API this browser is signed in to the app, once per page load, so a
 * chip it taps is counted as the workspace's own and left out (an owner trying
 * their card, a colleague checking a chip). Best-effort; it opens nothing.
 */
export function claimThisBrowser() {
  if (claimed) return;
  let viewer: string | null = null;
  try {
    viewer = localStorage.getItem('vertex_token');
  } catch {
    return;
  }
  if (!viewer) return;
  claimed = true;
  try {
    fetch(`${API_URL}/track/device`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitorId: visitorId(), viewer }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // ignore
  }
}
