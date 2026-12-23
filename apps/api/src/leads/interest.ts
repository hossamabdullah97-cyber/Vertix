/**
 * How interested a lead looks, from 0 to 100: read from what they did with the
 * card, never guessed. Each part is something that happened, so the number can
 * always be explained by the sign shown beside it.
 */

export type Warmth = 'COLD' | 'WARM' | 'HOT';
const DAY = 86_400_000;
/** Visits older than this say nothing about today. */
export const INTEREST_DAYS = 30;

/** What a lead did on the workspace's cards lately, as the events count it. */
export interface Trace {
  /** Times they opened a card in the last seven days, and in all the time looked at. */
  week: number;
  visits: number;
  saves: number;
  /** Taps on a way to reach, book or pay the card's owner, and on anything else. */
  reaches: number;
  clicks: number;
  last: { type: string; action: string | null; at: Date } | null;
}
export interface InterestLead {
  source: string | null;
  temperature: Warmth;
  createdAt: Date;
}
export type Sign = { kind: 'visits' | 'click' | 'save' | 'left' | 'met' | 'added'; at: string; count?: number; action?: string };
export interface Interest {
  score: number;
  warmth: Warmth;
  sign: Sign;
}

/** Those who gave their details themselves, and those met in person. */
const LEFT = new Set(['card_form', 'nfc_scan', 'share', 'meeting', 'quote', 'qr']);
const MET = new Set(['in_person', 'card_scan']);
export const REACHES = ['WHATSAPP', 'CALL', 'EMAIL', 'BOOK_MEETING', 'REQUEST_QUOTE', 'MAPS'] as const;

export const warmthOf = (score: number): Warmth => (score >= 70 ? 'HOT' : score >= 45 ? 'WARM' : 'COLD');

export function interestOf(lead: InterestLead, trace: Trace | null, now = Date.now()): Interest {
  const from = lead.source ?? '';
  const came = LEFT.has(from) ? 'left' : MET.has(from) ? 'met' : 'added';
  let score = came === 'left' ? 30 : came === 'met' ? 20 : 5;
  if (trace) {
    score += Math.min(trace.visits, 4) * 5 + Math.min(trace.week, 3) * 5;
    score += trace.saves ? 10 : 0;
    score += Math.min(trace.reaches, 2) * 10 + Math.min(trace.clicks, 2) * 4;
  }
  // The latest thing known about them, and how fresh it is.
  const at = trace?.last && trace.last.at > lead.createdAt ? trace.last.at : lead.createdAt;
  const age = now - at.getTime();
  score += age < DAY ? 15 : age < 3 * DAY ? 10 : age < 7 * DAY ? 5 : 0;
  if (age > 14 * DAY) score *= 0.6;
  // What the owner decided themselves is never said to be less.
  score = Math.max(score, lead.temperature === 'HOT' ? 75 : lead.temperature === 'WARM' ? 50 : 0);
  score = Math.max(1, Math.min(99, Math.round(score)));

  return { score, warmth: warmthOf(score), sign: signOf(lead, trace, came) };
}

function signOf(lead: InterestLead, trace: Trace | null, came: 'left' | 'met' | 'added'): Sign {
  const last = trace?.last;
  if (last?.type === 'CLICK') return { kind: 'click', at: last.at.toISOString(), ...(last.action ? { action: last.action } : {}) };
  if (last?.type === 'SAVE') return { kind: 'save', at: last.at.toISOString() };
  // One opening is the visit they left their details on; more is them coming back.
  if (last && trace.visits > 1) return { kind: 'visits', at: last.at.toISOString(), count: trace.week > 1 ? trace.week : trace.visits };
  return { kind: came, at: lead.createdAt.toISOString() };
}
