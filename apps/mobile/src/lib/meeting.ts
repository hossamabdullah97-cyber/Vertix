import { whatsappHref, type Lead } from './crm';
import { remindAt } from './tasks';
import { occasionOn, type Occasion } from '@/web/occasions';

/** Meeting someone, as it is taken down on the spot: who they are, where, and what comes next. */
export interface Person {
  name: string;
  title: string;
  company: string;
  phone: string;
  email: string;
  website: string;
}
export const NOBODY: Person = { name: '', title: '', company: '', phone: '', email: '', website: '' };
export const REMINDERS = ['tomorrow', 'in3', 'week'] as const;
export type Reminder = (typeof REMINDERS)[number];

export interface Moment {
  place: string;
  warmth: Lead['temperature'];
  note: string;
  remind: Reminder | null;
  /** Stay in touch, a message at a time, in this language. */
  follow?: 'ar' | 'en' | null;
}

/** Enough to keep them: something to call them by, or a way to reach them. */
export const enough = (p: Person) => !!(p.name.trim() || p.phone.trim() || p.email.trim());

const HERE = 12 * 3_600_000;
/** What was last said here, for the next person at the same stand before any list is read again. */
let last: { place: string; at: number } | null = null;
export const stay = (place: string, now = Date.now()) => (last = place ? { place, at: now } : null);

const day = (now: number) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * The places to choose from, and the one it most likely is: the occasion
 * running today, else where someone was met in the last hours.
 */
export function placesFor(occasions: Occasion[], leads: Pick<Lead, 'metAt' | 'createdAt'>[], now = Date.now()): { likely: string; places: string[] } {
  const running = occasionOn(occasions, day(now))?.occasion.name.trim() ?? '';
  const met = [...leads].filter((l) => l.metAt?.trim()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const lately = last && now - last.at < HERE ? last.place : met[0] && now - new Date(met[0].createdAt).getTime() < HERE ? met[0].metAt!.trim() : '';
  const places = [...new Set([running, lately, ...met.map((l) => l.metAt!.trim())].filter(Boolean))].slice(0, 4);
  return { likely: lately || running, places };
}

export const reminderAt = (r: Reminder, now = new Date()) => remindAt(r, now);

/** An id for someone new, made on this phone: sent twice, they are still added once. */
export const newId = (now = Date.now()) => `c${now.toString(36)}${Array.from({ length: 16 }, () => Math.floor(Math.random() * 36).toString(36)).join('')}`;

/** Everything in one request, so a meeting taken down without a connection arrives whole. */
export function meetingBody(p: Person, m: Moment, more: { id: string; source: 'card_scan' | 'in_person'; extra?: string; photoUrl?: string | null; task: string; whatsapp: boolean }, now = new Date()) {
  const said = (s: string) => s.trim() || undefined;
  const note = [m.note, p.website && `${p.website}`, more.extra].map((x) => x?.trim()).filter(Boolean).join('\n').slice(0, 1000);
  return {
    id: more.id,
    source: more.source,
    name: said(p.name),
    phone: said(p.phone),
    email: said(p.email),
    company: said(p.company),
    title: said(p.title),
    note: note || undefined,
    temperature: m.warmth,
    metAt: said(m.place)?.slice(0, 120),
    photoUrl: more.photoUrl || undefined,
    followUp: m.follow && (said(p.phone) || said(p.email)) ? { lang: m.follow } : undefined,
    // One or the other: each message of a follow-up is brought up on its own day.
    remind: m.remind && !m.follow ? { at: reminderAt(m.remind, now).toISOString(), title: more.task.slice(0, 200) } : undefined,
    contacted: more.whatsapp ? ('WHATSAPP' as const) : undefined,
  };
}

/** Whether this is someone already kept: the same number, however it is written, or the same address. */
export function alreadyKept<T extends Pick<Lead, 'phone' | 'email'>>(leads: T[], p: Pick<Person, 'phone' | 'email'>): T | undefined {
  const phone = p.phone.trim() ? whatsappHref(p.phone) : null;
  const email = p.email.trim().toLowerCase();
  return leads.find((l) => (phone && l.phone && whatsappHref(l.phone) === phone) || (email && l.email?.trim().toLowerCase() === email));
}
