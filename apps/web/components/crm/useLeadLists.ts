'use client';

import { useCallback, useRef, useState } from 'react';
import { authFetch, peek } from '@/lib/client';
import type { Lead } from '@/lib/crm';
import { added, leadPagePath, listKey, moved, type LeadLists, type LeadPage, type LeadQuery } from '@/lib/lead-lists';

export const LIST_PAGE = 30;

/**
 * The leads on screen, read a page at a time and kept once each, so one that
 * is changed in its panel changes in every list that shows it.
 */
export function useLeadLists() {
  const [byId, setById] = useState<Record<string, Lead>>({});
  const [lists, setLists] = useState<LeadLists>({});
  const now = useRef(lists);
  now.current = lists;
  // Each list's latest question; an answer to an older one is dropped.
  const asked = useRef<Record<string, number>>({});

  const keep = useCallback((items: Lead[]) => setById((m) => ({ ...m, ...Object.fromEntries(items.map((l) => [l.id, { ...m[l.id], ...l }])) })), []);

  /** Reads a list from its start; what it showed before stays until the answer. */
  const open = useCallback(
    async (query: LeadQuery, limit = LIST_PAGE) => {
      const key = listKey(query);
      const path = leadPagePath(query, limit);
      const turn = (asked.current[key] = (asked.current[key] ?? 0) + 1);
      const show = (p: LeadPage, state: 'loading' | 'ready') => {
        keep(p.items);
        setLists((all) => ({ ...all, [key]: { query, ids: p.items.map((l) => l.id), next: p.next, total: p.total ?? p.items.length, state } }));
      };
      const seen = now.current[key] ? null : peek<LeadPage>(path);
      if (seen) show(seen, 'loading');
      else setLists((all) => ({ ...all, [key]: all[key] ?? { query, ids: [], next: null, total: 0, state: 'loading' } }));
      try {
        const page = await authFetch<LeadPage>(path);
        if (asked.current[key] === turn) show(page, 'ready');
      } catch (e) {
        if (asked.current[key] === turn) setLists((all) => (all[key] ? { ...all, [key]: { ...all[key]!, state: 'failed' } } : all));
        throw e;
      }
    },
    [keep],
  );

  /** The next page under what a list already shows. */
  const more = useCallback(
    async (query: LeadQuery, limit = LIST_PAGE) => {
      const key = listKey(query);
      const list = now.current[key];
      if (!list?.next || list.state !== 'ready') return;
      const turn = asked.current[key];
      const set = (patch: (l: NonNullable<typeof list>) => Partial<typeof list>) => setLists((all) => (all[key] ? { ...all, [key]: { ...all[key]!, ...patch(all[key]!) } } : all));
      set(() => ({ state: 'more' }));
      try {
        const page = await authFetch<LeadPage>(leadPagePath(query, limit, list.next));
        if (asked.current[key] !== turn) return;
        keep(page.items);
        set((l) => ({ ids: [...l.ids, ...page.items.map((x) => x.id).filter((id) => !l.ids.includes(id))], next: page.next, state: 'ready' }));
      } catch (e) {
        set(() => ({ state: 'ready' }));
        throw e;
      }
    },
    [keep],
  );

  /** Every list read again from its start, as after an import or a merge. */
  const reload = useCallback(() => Promise.all(Object.values(now.current).map((l) => open(l.query))), [open]);
  const patch = useCallback((id: string, change: (l: Lead) => Lead) => setById((m) => (m[id] ? { ...m, [id]: change(m[id]!) } : m)), []);
  const move = useCallback((id: string, from: string | null, to: string | null, first?: string) => setLists((all) => moved(all, id, from, to, first)), []);
  const add = useCallback(
    (lead: Lead, first?: string) => {
      keep([lead]);
      setLists((all) => added(all, lead, first));
    },
    [keep],
  );

  return { byId, lists, open, more, reload, keep, patch, move, add, listOf: (query: LeadQuery) => lists[listKey(query)] };
}
