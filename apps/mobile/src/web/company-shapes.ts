// Copied from packages/shared/src/index.ts by scripts/sync-web.mjs: change it there.
import type { LostReason } from './shared';

export const SALE_SOURCES = ['chip', 'qr', 'signature', 'video', 'link', 'team', 'integration', 'import'] as const;
export type SaleSource = (typeof SALE_SOURCES)[number];
/** Lists of people behind the report's numbers (GET /reports/company/people?key=). */
export const REPORT_LISTS = ['waiting', 'quiet', 'returned', 'unexplained', 'unvalued'] as const;
export type ReportList = (typeof REPORT_LISTS)[number];
export interface ReportPerson {
  id: string;
  name: string | null;
  email: string;
  avatarUrl: string | null;
}
export interface CompanyReport {
  days: number;
  zone: string;
  /** The first and the last day it covers, YYYY-MM-DD where the reader is. */
  from: string;
  to: string;
  /** What to do now, whatever the period. */
  todo: {
    /** Nobody has reached out for two days. `top` has the most of them. */
    waiting: { count: number; top: { person: ReportPerson; count: number } | null; occasion: { name: string; count: number } | null };
    /** Open deals nobody has touched, nor planned to, for a week. */
    quiet: { count: number; value: number };
    /** Opened a card again this week, and nobody has written since. */
    returned: { count: number };
    unexplained: { count: number };
    unvalued: { count: number };
  };
  /** The period, and as many days before it. Imported lists are not new leads. */
  now: CompanyPeriod;
  before: CompanyPeriod;
  imported: number;
  members: {
    /** null: nobody's. */
    person: ReportPerson | null;
    leads: number;
    /** By when half of their leads had an answer; null: half have none yet. */
    replyHours: number | null;
    /** Leads the time is worked out from: not those of the last day still waiting. */
    timed: number;
    waiting: number;
  }[];
  sources: { source: SaleSource; leads: number; won: number; value: number }[];
  occasion: {
    id: string;
    name: string;
    startsOn: string;
    endsOn: string;
    cost: number | null;
    leads: number;
    won: { count: number; value: number };
    open: { count: number; value: number };
  } | null;
  /** Lost in the period, by reason; null: nobody said. */
  lost: { reason: LostReason | null; count: number }[];
  forecast: {
    open: { count: number; value: number; unvalued: number };
    /** Deals that ended in the last twelve months. */
    year: { won: number; closed: number };
    /** Too few ended deals to say: null. */
    expected: number | null;
  };
}
export interface CompanyPeriod {
  leads: number;
  won: number;
  value: number;
  lost: number;
  replyHours: number | null;
  timed: number;
}
/** A lead in one of the report's lists. */
export interface ReportLead {
  id: string;
  name: string | null;
  company: string | null;
  email: string | null;
  phone: string | null;
  photoUrl: string | null;
  source: SaleSource;
  value: number;
  createdAt: string;
  /** What the list is about: waiting since, last touched, came back, or lost on. */
  since: string;
  person: ReportPerson | null;
}
/** Below this many, a source's leads say little about it. */
export const FEW_LEADS = 10;
/** Below this many ended deals, a win rate says little. */
export const FEW_DEALS = 10;
