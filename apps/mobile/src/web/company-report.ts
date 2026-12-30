// Copied from apps/web/lib/company-report.ts by scripts/sync-web.mjs: change it there.
import { FEW_LEADS, type CompanyReport, type ReportList } from './shared';
import { change, formatChange, zoneHere } from './analytics';
import { formatNumber } from './format';
import { formatMoneyFull } from './crm';
import type { Locale } from './i18n/config';

export type { CompanyReport, ReportLead, ReportList, SaleSource } from './shared';

export const REPORT_PERIODS = [30, 90, 365] as const;
export type ReportDays = (typeof REPORT_PERIODS)[number];
export const reportPath = (days: number, zone = zoneHere()) => `/reports/company?days=${days}${zone ? `&tz=${encodeURIComponent(zone)}` : ''}`;
export const peoplePath = (key: ReportList, member?: string) => `/reports/company/people?key=${key}${member ? `&member=${encodeURIComponent(member)}` : ''}`;

export type Todo = ReportList | 'cost';
/** What to do first: people before paperwork, three at most. */
export function todosOf(r: CompanyReport): Todo[] {
  const { todo, occasion } = r;
  const all: [Todo, boolean][] = [
    ['waiting', todo.waiting.count > 0],
    ['quiet', todo.quiet.count > 0],
    ['returned', todo.returned.count > 0],
    ['cost', !!occasion && occasion.cost === null && occasion.leads > 0],
    ['unexplained', todo.unexplained.count > 0],
    ['unvalued', todo.unvalued.count > 0],
  ];
  return all.filter(([, on]) => on).map(([k]) => k).slice(0, 3);
}

/** Nothing has come in yet, so there is nothing to report. */
export const isEmptyReport = (r: CompanyReport) => !r.now.leads && !r.now.won && !r.now.lost && !r.imported && !r.before.leads && !r.members.length && !r.forecast.year.closed && !r.forecast.open.count && !todosOf(r).length;

/** A percentage is worth saying when what it is worked out from is not a handful. */
const ENOUGH = 10;
export function against(now: number, before: number, base = before): string | null {
  const pct = change(now, before);
  return pct === null || base < ENOUGH ? null : `\u2066${formatChange(pct)}\u2069`;
}

const unit = (n: number, of: 'minute' | 'hour' | 'day', locale: Locale) => formatNumber(n, locale, { style: 'unit', unit: of, unitDisplay: 'long', maximumFractionDigits: 0 });
/** "45 minutes", "3 hours", "2 days": how long an answer took. */
export function span(hours: number, locale: Locale): string {
  const minutes = Math.max(1, Math.round(hours * 60));
  if (minutes < 60) return unit(minutes, 'minute', locale);
  if (hours < 47.5) return unit(Math.max(1, Math.round(hours)), 'hour', locale);
  return unit(Math.round(hours / 24), 'day', locale);
}
/** How long something has been so: whole days that have passed, never rounded up. */
export function elapsed(since: string, locale: Locale, now = Date.now()): string {
  const hours = Math.max(0, (now - Date.parse(since)) / 3_600_000);
  return hours < 48 ? span(Math.max(1, Math.floor(hours)), locale) : unit(Math.floor(hours / 24), 'day', locale);
}
/** Clearly slower or faster, not a few minutes either way. */
export function pace(now: number | null, before: number | null): 'slower' | 'faster' | null {
  if (now === null || before === null || Math.abs(now - before) < 0.25) return null;
  return now > before * 1.2 ? 'slower' : now < before * 0.8 ? 'faster' : null;
}

/** An amount as part of a sentence: "ج.م" without its own full stop, which the sentence's would double. */
export const pounds = (v: number, locale: Locale) => formatMoneyFull(v, locale).replace(/\.(\u200f?)$/, '$1');

/** A forecast is not known to the pound: its first two digits. */
export function roughly(n: number): number {
  if (n <= 0) return 0;
  const step = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / step) * step;
}

/** What each pound spent brought back, as people say it: 3.7, or 0.25 below one. */
export function perPound(value: number, cost: number | null): number | null {
  if (!cost) return null;
  const r = value / cost;
  return r >= 1 ? Math.round(r * 10) / 10 : Math.round(r * 100) / 100;
}

/** The sources with too few leads to judge by, or 'all' when none has enough. */
export function tooFew(r: CompanyReport): CompanyReport['sources'][number]['source'][] | 'all' {
  const seen = r.sources.filter((s) => s.leads > 0);
  const few = seen.filter((s) => s.leads < FEW_LEADS);
  return few.length && few.length === seen.length ? 'all' : few.map((s) => s.source);
}

/** A cost as people type one: "45,000", "٤٥٠٠٠". Null: nothing; undefined: not a number. */
export function readCost(text: string): number | null | undefined {
  const plain = text.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[\s,٬،']/g, '');
  if (!plain) return null;
  return /^\d{1,10}$/.test(plain) && Number(plain) <= 2_000_000_000 ? Number(plain) : undefined;
}
