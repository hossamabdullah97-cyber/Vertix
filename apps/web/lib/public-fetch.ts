import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { SERVER_API_URL } from '@/lib/api';

/**
 * What a public read came to: the answer (perhaps a kept copy, while the API
 * is away), "there is no such thing" (the API said so), or "the API could not
 * be asked just now". The last two must not be confused: a card whose API is
 * restarting is not a deleted card.
 */
export type PublicRead<T> = { state: 'ok'; data: T; stale: boolean } | { state: 'missing' } | { state: 'unavailable' };

/** How long a kept copy may stand in for the API: a deploy or a short outage, not a week of silence. */
const KEEP_FOR_MS = 7 * 24 * 60 * 60 * 1000;
/** One try's limit, and the whole read's when there is no copy to fall back on. */
const TRY_MS = 3000;
const BUDGET_MS = 7000;
const MEMORY_ITEMS = 500;

// Kept on disk as well as in memory, so a copy outlives this server's own
// restart (the website and the API redeploy one after the other).
const DIR = path.join(process.env.PUBLIC_CACHE_DIR || tmpdir(), 'vertex-public-cache');
const memory = new Map<string, { at: number; data: unknown }>();

const fileOf = (key: string) => path.join(DIR, createHash('sha256').update(key).digest('hex').slice(0, 40) + '.json');

async function keep(key: string, data: unknown) {
  const entry = { at: Date.now(), data };
  memory.delete(key);
  memory.set(key, entry);
  if (memory.size > MEMORY_ITEMS) memory.delete(memory.keys().next().value!);
  try {
    await mkdir(DIR, { recursive: true });
    const file = fileOf(key);
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(entry));
    await rename(tmp, file);
  } catch {
    // A read-only or full disk: the copy in memory still serves.
  }
}

async function recall<T>(key: string): Promise<T | null> {
  let entry = memory.get(key) as { at: number; data: T } | undefined;
  if (!entry) {
    try {
      entry = JSON.parse(await readFile(fileOf(key), 'utf8'));
    } catch {
      return null;
    }
  }
  return entry && Date.now() - entry.at < KEEP_FOR_MS ? entry.data : null;
}

async function forget(key: string) {
  memory.delete(key);
  await rm(fileOf(key), { force: true }).catch(() => undefined);
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One call: its status and answer, or status 0 when the API did not answer at all. */
async function ask(apiPath: string, headers: Record<string, string>): Promise<{ status: number; data?: unknown }> {
  try {
    const res = await fetch(`${SERVER_API_URL}${apiPath}`, { cache: 'no-store', headers, signal: AbortSignal.timeout(TRY_MS) });
    if (!res.ok) return { status: res.status };
    return { status: res.status, data: await res.json() };
  } catch {
    return { status: 0 };
  }
}

/**
 * A public read (a card) that rides out the API's restarts. An answer is kept;
 * "not found" forgets it. When the API cannot be reached, is restarting
 * (502/503/504) or is busy (429), the read tries again for a few seconds, or
 * at once falls back on the last answer it kept.
 */
export async function readPublic<T>(apiPath: string, headers: Record<string, string> = {}, budgetMs = BUDGET_MS): Promise<PublicRead<T>> {
  const started = Date.now();
  for (let attempt = 0; ; attempt++) {
    const r = await ask(apiPath, headers);
    if (r.status >= 200 && r.status < 300) {
      await keep(apiPath, r.data);
      return { state: 'ok', data: r.data as T, stale: false };
    }
    const passing = r.status === 0 || r.status === 429 || r.status >= 500;
    if (!passing) {
      // The API's own answer: no such card, or not for this visitor.
      if (r.status === 404 || r.status === 410) await forget(apiPath);
      return { state: 'missing' };
    }
    const kept = await recall<T>(apiPath);
    if (kept !== null) return { state: 'ok', data: kept, stale: true };
    if (Date.now() - started > budgetMs - TRY_MS) return { state: 'unavailable' };
    await pause(attempt === 0 ? 500 : 1500);
  }
}
