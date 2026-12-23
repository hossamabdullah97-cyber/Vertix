// Copied from apps/web/lib/lead-lists.ts by scripts/sync-web.mjs: change it there.
import type { Lead, Temp } from './crm';

/** What narrows a list of leads; asked of the server, so it covers every lead and not only those on screen. */
export type LeadQuery = { stage?: string; q?: string; temperature?: Temp; source?: string; minValue?: number };
export type LeadPage = { items: Lead[]; next: string | null; total: number | null };
export type LeadSummary = {
  total: number;
  byStage: Record<string, { count: number; value: number }>;
  sources: { source: string; count: number }[];
  /** By card id. */
  byCard: Record<string, number>;
  byTemperature: Partial<Record<Temp, number>>;
  waiting: number;
  oldestWaitingAt: string | null;
  meetings: { lead: { id: string; name: string | null; email: string | null; phone: string | null }; at: string; timezone: string | null; accepted: boolean }[];
};

/** The address of a screen of leads; the same question always has the same address, so its answer can be shown again at once. */
export function leadPagePath(query: LeadQuery & { waiting?: boolean }, limit: number, cursor?: string | null): string {
  const p = new URLSearchParams({ limit: String(limit) });
  if (query.waiting) p.set('waiting', '1');
  if (query.stage) p.set('stage', query.stage);
  if (query.q?.trim()) p.set('q', query.q.trim());
  if (query.temperature) p.set('temperature', query.temperature);
  if (query.source) p.set('source', query.source);
  if (query.minValue) p.set('minValue', String(query.minValue));
  if (cursor) p.set('cursor', cursor);
  return `/leads/page?${p}`;
}

export type LeadList = { query: LeadQuery; ids: string[]; next: string | null; total: number; state: 'loading' | 'more' | 'ready' | 'failed' };
export type LeadLists = Record<string, LeadList>;
export const listKey = (query: LeadQuery) => leadPagePath(query, 0);

/** A lead that has just changed stage leaves the lists of the old one and tops those of the new. */
export function moved(lists: LeadLists, id: string, from: string | null, to: string | null, first: string | undefined): LeadLists {
  const [was, now] = [from ?? first, to ?? first];
  if (was === now) return lists;
  return Object.fromEntries(
    Object.entries(lists).map(([key, l]) => {
      if (l.query.stage === was && l.ids.includes(id)) return [key, { ...l, ids: l.ids.filter((x) => x !== id), total: Math.max(0, l.total - 1) }];
      if (l.query.stage === now && !l.ids.includes(id)) return [key, { ...l, ids: [id, ...l.ids], total: l.total + 1 }];
      return [key, l];
    }),
  );
}

/** A lead just added, on top of every list it belongs to that is not narrowed by a search. */
export function added(lists: LeadLists, lead: Pick<Lead, 'id' | 'stageId'>, first: string | undefined): LeadLists {
  return Object.fromEntries(
    Object.entries(lists).map(([key, l]) => {
      const { stage, ...rest } = l.query;
      const belongs = !Object.values(rest).some(Boolean) && (!stage || stage === (lead.stageId ?? first));
      return [key, belongs && !l.ids.includes(lead.id) ? { ...l, ids: [lead.id, ...l.ids], total: l.total + 1 } : l];
    }),
  );
}
