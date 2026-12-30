// Copied from apps/web/lib/analytics.ts by scripts/sync-web.mjs: change it there.
/**
 * The numbers Home, Analytics and the phone app show. They are counted in one
 * place, the API (apps/api/src/analytics/counting.ts), over whole calendar
 * days where the reader is: people, each once in the period, and beside them
 * the times.
 */

export const DAY = 86_400_000;

export type EventType = 'VIEW' | 'CLICK' | 'SAVE' | 'SHARE' | 'NFC_SCAN';
/** What people do with a card. LEFT: left their details on it. */
export type Did = EventType | 'LEFT';
type Per<T> = Record<Did, T>;

/** One period, from /analytics/numbers. */
export interface Measure {
  /** Different people who did each thing. */
  people: Per<number>;
  /** How many times it was done. */
  times: Per<number>;
  /** Of the taps, those by someone who had tapped the same chip before. */
  repeatTaps: number;
  /** Different people who did anything at all. */
  reached: number;
  /** Every lead added, whoever added it. */
  leads: number;
}
export interface Numbers {
  days: number;
  /** Calendar days, oldest first; the last is today. */
  keys: string[];
  now: Measure;
  /** As many days before, up to the same hour of the last one. */
  before: Measure;
  /** By day, in the order of `keys`: someone who came on two days is in both, and once in `now`. */
  daily: { people: Per<number[]>; times: Per<number[]>; leads: number[] };
  /** Long periods by week, counted back from today: people once a week. */
  weeks?: { from: string; to: string; people: Per<number>; times: Per<number> }[];
}
/** One card over its whole life, from /analytics/cards. */
export type CardNumbers = Pick<Measure, 'people' | 'times' | 'repeatTaps'>;

/** Where the reader is, so a day is their day. */
export function zoneHere(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}
export const numbersPath = (days: number, zone = zoneHere()) => `/analytics/numbers?days=${days}${zone ? `&tz=${encodeURIComponent(zone)}` : ''}`;

/** A calendar day's name (YYYY-MM-DD) on the reader's own calendar. */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** When the last `days` calendar days began here, today the last of them. */
export function startOf(days: number, now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1);
}

/** `?from=…&to=…` for the analytics endpoints. */
export function rangeQuery(from: Date, to: Date): string {
  return `?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`;
}

/** A period-over-period change in percent, or null when there is nothing to compare against. */
export function change(current: number, previous: number): number | null {
  return previous > 0 ? ((current - previous) / previous) * 100 : null;
}

/** "+12%", "−3.5%": one decimal below ten, whole numbers above. */
export function formatChange(pct: number): string {
  const abs = Math.abs(pct);
  return `${pct >= 0 ? '+' : '−'}${abs < 10 ? abs.toFixed(1) : Math.round(abs)}%`;
}

/** `part` as a share of `whole`, or 0 when there is no whole. */
export function shareOf(part: number, whole: number): number {
  return whole > 0 ? (part / whole) * 100 : 0;
}
