import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ApiError } from './api';
import { amend, look, recall, watch } from './cache';
import { freshen } from './fresh';
import { useSession } from './session';

interface State {
  of: string | null;
  error: string | null;
  loading: boolean;
  refreshing: boolean;
  /** Read since this page opened. */
  fresh: boolean;
}
const begin = (of: string | null): State => ({ of, error: null, loading: of !== null, refreshing: false, fresh: false });

/**
 * Reads a path in the open workspace: loading, the data, an error, and a way
 * to read it again. Read again when the workspace changes. What was last read
 * shows from the first moment, and stays when there is no connection (savedAt
 * then says from when). `seed` is what another page already knows of it, shown
 * until it has been read once.
 *
 * `reload` is asked for by a pull, and shows it; `refresh` is not, and does not.
 */
export function useApi<T>(path: string | null, seed?: (org: string | null) => T | null | undefined) {
  const { workspace } = useSession();
  const org = workspace?.org.id ?? null;
  const of = path === null ? null : `${org ?? '-'}:${path}`;

  const subscribe = useCallback((f: () => void) => (path === null ? () => undefined : watch(org, path, f)), [org, path]);
  const snapshot = () => (path === null ? undefined : look<T>(org, path)?.data);
  const known = useSyncExternalStore(subscribe, snapshot, snapshot);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const seeded = useMemo(() => (path !== null && known === undefined ? (seed?.(org) ?? null) : null), [of, known === undefined]);
  const data = known ?? seeded;

  const [kept, set] = useState<State>(() => begin(of));
  // Another workspace (or path): nothing of the last one stays on screen.
  const state = kept.of === of ? kept : begin(of);
  const seq = useRef(0);

  const load = useCallback(
    async (pull = false) => {
      if (path === null) return;
      const n = ++seq.current;
      const mine = (change: Partial<State>) =>
        n === seq.current &&
        set((s) => {
          const next = { ...(s.of === of ? s : begin(of)), ...change };
          return s.of === of && s.error === next.error && s.loading === next.loading && s.refreshing === next.refreshing && s.fresh === next.fresh ? s : next;
        });
      if (pull) mine({ refreshing: true });
      const before = recall(org, path);
      try {
        await freshen(org, path);
        mine({ error: null, fresh: true, loading: false, refreshing: false });
      } catch (e) {
        await before;
        // No connection with something to show: show it, saying from when.
        const offline = e instanceof ApiError && e.status === 0 && look(org, path);
        mine({ ...(offline ? {} : { error: (e as Error).message }), loading: false, refreshing: false });
      }
    },
    [path, org, of],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const latest = useRef(data);
  latest.current = data;
  const setData = useCallback(
    (next: T | null | ((now: T | null) => T | null)) => {
      if (path === null) return;
      const now = look<T>(org, path)?.data ?? latest.current;
      amend(org, path, typeof next === 'function' ? (next as (now: T | null) => T | null)(now) : next);
    },
    [org, path],
  );

  return {
    data,
    setData,
    error: state.error,
    loading: state.loading,
    refreshing: state.refreshing,
    savedAt: path !== null && known !== undefined && !state.fresh ? (look(org, path)?.at ?? null) : null,
    reload: useCallback(() => load(true), [load]),
    refresh: useCallback(() => load(), [load]),
  };
}
