import type { LostReason } from '@/web/shared';
import { fold } from '@/web/help';
/** A lead as the API lists it (GET /leads). The same rules as the web (apps/web/lib/crm.ts). */
export interface Lead {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  company: string | null;
  score: number;
  value: number;
  temperature: 'COLD' | 'WARM' | 'HOT';
  source: string;
  /** Where they were met, in the owner's words. */
  metAt?: string | null;
  photoUrl?: string | null;
  stageId: string | null;
  /** Why the deal was lost, while it is and when someone said. */
  lostReason?: LostReason | null;
  assignedTo?: string | null;
  firstContactedAt?: string | null;
  lastContactedAt?: string | null;
  lastVisitAt?: string | null;
  createdAt: string;
  card: { slug: string } | null;
  /** The workspace's own fields, by field id. */
  customFields?: Record<string, string | number | boolean> | null;
  /** What they asked for when they left their details; only on the lists that carry it. */
  request?: { note: string | null; intent: string | null; meetingAt: string | null; timezone: string | null } | null;
}

/** How interested a lead looks, and the last sign of it (GET /leads/interest; the rule is in apps/api/src/leads/interest.ts). */
export interface Interest {
  id: string;
  score: number;
  warmth: Lead['temperature'];
  sign: { kind: 'visits' | 'click' | 'save' | 'left' | 'met' | 'added'; at: string; count?: number; action?: string };
}

export interface Stage {
  id: string;
  name: string;
  order: number;
  color?: string | null;
}

export interface Task {
  id: string;
  title: string;
  dueDate: string | null;
  completed: boolean;
  completedAt: string | null;
  leadId: string | null;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  createdAt: string;
  lead: { id: string; name: string | null } | null;
}

const HOUR = 3_600_000;
const WAITING_FLAG_HOURS = 24;
const WAITING_GIVE_UP_HOURS = 14 * 24;

/** Hours a lead has waited for anyone to reach out, or null once someone has. */
export function waitingHours(lead: Pick<Lead, 'firstContactedAt' | 'createdAt'>, now = Date.now()): number | null {
  if (lead.firstContactedAt) return null;
  const h = Math.floor((now - new Date(lead.createdAt).getTime()) / HOUR);
  return h >= 0 ? h : 0;
}

/** Whether a lead is flagged as waiting for a reply. */
export function awaitsReply(lead: Pick<Lead, 'firstContactedAt' | 'createdAt'>, now = Date.now()): boolean {
  const h = waitingHours(lead, now);
  return h !== null && h >= WAITING_FLAG_HOURS && h <= WAITING_GIVE_UP_HOURS;
}

/** When the lead came back to a card lately (not the visit they left their details on). */
export function returnedAt(lead: Pick<Lead, 'lastVisitAt' | 'createdAt'>, now = Date.now()): string | null {
  if (!lead.lastVisitAt) return null;
  const at = new Date(lead.lastVisitAt).getTime();
  if (at - new Date(lead.createdAt).getTime() < 30 * 60_000) return null;
  return now - at < 7 * 24 * HOUR ? lead.lastVisitAt : null;
}

/** A wa.me link to the lead's number (Egyptian 01… understood), with a message ready. */
export function whatsappHref(phone: string, text?: string): string | null {
  let d = phone.replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  else if (/^01[0125]\d{8}$/.test(d)) d = `20${d.slice(1)}`;
  if (!/^[1-9]\d{7,14}$/.test(d)) return null;
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

/** Leads matching what was typed: name, company, email or phone. */
export function search<T extends Pick<Lead, 'name' | 'company' | 'email' | 'phone'>>(leads: T[], q: string): T[] {
  const s = fold(q.trim());
  if (!s) return leads;
  const digits = s.replace(/\D/g, '');
  return leads.filter(
    (l) =>
      [l.name, l.company, l.email].some((v) => v && fold(v).includes(s)) ||
      (digits.length >= 3 && (l.phone ?? '').replace(/\D/g, '').includes(digits)),
  );
}

export type LeadFilter = 'all' | 'waiting' | 'back' | 'hot' | 'warm' | 'cold';

/** `warmth` says how each looks, where that is known; what the owner wrote down, where it is not. */
export function filterLeads<T extends Lead>(leads: T[], f: LeadFilter, now = Date.now(), warmth: (l: T) => Lead['temperature'] = (l) => l.temperature): T[] {
  switch (f) {
    case 'all':
      return leads;
    case 'waiting':
      return leads.filter((l) => awaitsReply(l, now));
    case 'hot':
      return leads.filter((l) => warmth(l) === 'HOT');
    case 'warm':
      return leads.filter((l) => warmth(l) === 'WARM');
    case 'cold':
      return leads.filter((l) => warmth(l) === 'COLD');
    case 'back':
      return leads.filter((l) => returnedAt(l, now));
  }
}

/**
 * Who to talk to today, the most interested first: those nobody has answered
 * yet, those who came back, and anyone who looks hot and was not reached today.
 */
export function today<T extends Lead>(leads: T[], interest: Map<string, Interest>, now = Date.now()): T[] {
  const reached = (l: T) => !!l.lastContactedAt && now - new Date(l.lastContactedAt).getTime() < 24 * HOUR;
  const due = leads.filter((l) => {
    const h = waitingHours(l, now);
    if (h !== null && h <= WAITING_GIVE_UP_HOURS) return true;
    return !reached(l) && (!!returnedAt(l, now) || interest.get(l.id)?.warmth === 'HOT');
  });
  const score = (l: T) => interest.get(l.id)?.score ?? 0;
  return due.sort((a, b) => score(b) - score(a));
}

export type When = 'today' | 'yesterday' | 'week' | string;

/** Which part of the list a lead stands in, by when they came: today, yesterday, the last seven days, then month by month ("2026-11"). */
export function partOf(createdAt: string, now = Date.now()): When {
  const day = (t: number) => {
    const d = new Date(t);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  };
  const at = new Date(createdAt);
  const ago = day(now) - day(at.getTime());
  if (ago <= 0) return 'today';
  if (ago === 1) return 'yesterday';
  if (ago < 7) return 'week';
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}`;
}
