import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The last answer to each read, per workspace: in the app's memory while it is
 * open, so a page seen before opens already filled, and on the phone, so the
 * day's leads are still there at a fair with no signal. Every page that shows
 * the same answer shows the same one.
 */

const PREFIX = 'vertex_cache:';
/** A bigger answer is not kept: phones give an app little room for this. */
const MAX_CHARS = 1_500_000;
/** Answers held in memory; past these, the oldest one nobody is looking at goes. */
const MAX_HELD = 80;
/** An answer that has not changed is written again only this often, for its time. */
const REWRITE_MS = 5 * 60_000;

export interface Kept<T = unknown> {
  data: T;
  /** When the server said it. */
  at: number;
}
interface Held extends Kept {
  /** As the server said it, to tell a new answer from the same one; empty once changed here. */
  raw: string;
  wroteAt: number;
}

const held = new Map<string, Held>();
const watchers = new Map<string, Set<() => void>>();
let account = 0;

const key = (org: string | null, path: string) => `${PREFIX}${org ?? '-'}:${path}`;

function hold(k: string, next: Held) {
  held.delete(k);
  held.set(k, next);
  if (held.size > MAX_HELD) for (const old of held.keys()) if (old !== k && !watchers.get(old)?.size && held.delete(old)) break;
  watchers.get(k)?.forEach((f) => f());
}

/** What is in memory, at once; the same object for as long as nothing in it changed. */
export function look<T>(org: string | null, path: string): Kept<T> | undefined {
  return held.get(key(org, path)) as Kept<T> | undefined;
}

export function watch(org: string | null, path: string, f: () => void): () => void {
  const k = key(org, path);
  const set = watchers.get(k) ?? new Set();
  watchers.set(k, set.add(f));
  return () => {
    set.delete(f);
    if (!set.size && watchers.get(k) === set) watchers.delete(k);
  };
}

/** What the phone kept from another day, brought into memory unless something newer is there. */
export async function recall(org: string | null, path: string): Promise<void> {
  const k = key(org, path);
  const whose = account;
  if (held.has(k)) return;
  try {
    const raw = await AsyncStorage.getItem(k);
    const kept = raw ? (JSON.parse(raw) as Kept) : null;
    // Nothing kept as an answer is no answer.
    if (kept && kept.data !== null && whose === account && !held.has(k)) hold(k, { ...kept, raw: JSON.stringify(kept.data), wroteAt: kept.at });
  } catch {
    // As if nothing had been kept.
  }
}

/** Whose answers these are: one that comes after signing out is nobody's. */
export const era = () => account;

/** A fresh answer from the server. The same as before, nothing on screen is told of it. */
export async function keep(org: string | null, path: string, data: unknown): Promise<void> {
  const k = key(org, path);
  const whose = account;
  const at = Date.now();
  const raw = JSON.stringify(data) ?? 'null';
  const had = held.get(k);
  const same = had?.raw === raw;
  const wroteAt = same && at - had.wroteAt < REWRITE_MS ? had.wroteAt : at;
  if (same) Object.assign(had, { at, wroteAt });
  else hold(k, { data, at, raw, wroteAt });
  if (wroteAt !== at || raw.length > MAX_CHARS) return;
  // Once the page has been drawn: writing it down is in nobody's way.
  await new Promise((r) => setTimeout(r, 300));
  if (whose !== account) return;
  await AsyncStorage.setItem(k, `{"data":${raw},"at":${at}}`).catch(() => undefined); // Full or unavailable: the app works without it.
}

/** Changed here, before (or without) asking the server again. */
export function amend(org: string | null, path: string, data: unknown) {
  const k = key(org, path);
  hold(k, { data, at: held.get(k)?.at ?? Date.now(), raw: '', wroteAt: 0 });
}

/** Signing out: what was kept belongs to that account. */
export async function clearCache() {
  account++;
  held.clear();
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
    if (keys.length) await AsyncStorage.multiRemove(keys);
  } catch {
    // Nothing to do.
  }
}
