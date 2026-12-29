import { api, changes, changesDone } from './api';
import { era, keep, look } from './cache';

interface Reading {
  since: number;
  run: Promise<void>;
}
const reading = new Map<string, Reading>();
/** The order questions were asked in: an older answer that comes late is left. */
let asked = 0;
const answered = new Map<string, number>();

async function read(org: string | null, path: string, k: string) {
  const whose = era();
  for (let turn = 0; ; turn++) {
    const since = changes();
    const n = ++asked;
    // In the workspace it is kept under, whichever is open by the time it is sent.
    const data = await api(path, org ? { orgId: org } : {});
    if (whose !== era()) return;
    // Something was changed meanwhile: this answer may be from before it. Asked again, twice at most.
    if (since !== changes() && turn < 2 && look(org, path)) {
      await changesDone();
      continue;
    }
    if (n > (answered.get(k) ?? 0)) {
      answered.set(k, n);
      void keep(org, path, data);
    }
    return;
  }
}

/** Reads a path into the cache. Asked for by several pages at once, it is asked once. */
export function freshen(org: string | null, path: string): Promise<void> {
  const k = `${era()}:${org ?? '-'}:${path}`;
  const now = reading.get(k);
  if (now && now.since === changes()) return now.run;
  const run = read(org, path, k).finally(() => {
    if (reading.get(k)?.run === run) reading.delete(k);
  });
  reading.set(k, { since: changes(), run });
  return run;
}
