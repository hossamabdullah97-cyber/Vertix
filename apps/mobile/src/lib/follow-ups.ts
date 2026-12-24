import { Linking } from 'react-native';
import { whatsappHref } from './crm';
import { write, type Written } from './outbox';

/** Someone being kept in touch with, and the message that is next (GET /follow-ups, packages/shared FollowUpItem). */
export interface FollowUp {
  leadId: string;
  name: string | null;
  company: string | null;
  phone: string | null;
  email: string | null;
  photoUrl: string | null;
  metAt: string | null;
  status: 'ON' | 'DONE' | 'STOPPED';
  reason: string | null;
  step: number;
  total: number;
  nextAt: string | null;
  message: string | null;
  /** The next one goes out by email, by itself. */
  auto: boolean;
}
export interface PlanStep {
  days: number;
  body: string;
}
export interface Plan {
  steps: PlanStep[];
  autoEmail: boolean;
  /** Whether the server can send email at all. */
  emailReady: boolean;
}
export const MAX_STEPS = 5;

/** Whether its next message is to be sent now, by whoever it belongs to. */
export const isDue = (f: Pick<FollowUp, 'status' | 'nextAt' | 'auto'>, now = Date.now()) => f.status === 'ON' && !f.auto && !!f.nextAt && new Date(f.nextAt).getTime() <= now;

/** Those to write to now, the longest waiting first, and those whose turn comes later. */
export function byTurn(list: FollowUp[], now = Date.now()): { due: FollowUp[]; later: FollowUp[] } {
  const on = list.filter((f) => f.status === 'ON' && f.nextAt).sort((a, b) => a.nextAt!.localeCompare(b.nextAt!));
  return { due: on.filter((f) => isDue(f, now)), later: on.filter((f) => !isDue(f, now)) };
}

/** Messages always one after another: a day moved past its neighbours moves them along. */
export function inTurn(steps: PlanStep[], at: number, days: number): PlanStep[] {
  const next = steps.map((s) => ({ ...s }));
  next[at]!.days = Math.max(at + 1, Math.min(90 - (steps.length - 1 - at), days));
  for (let i = at + 1; i < next.length; i += 1) next[i]!.days = Math.max(next[i]!.days, next[i - 1]!.days + 1);
  for (let i = at - 1; i >= 0; i -= 1) next[i]!.days = Math.min(next[i]!.days, next[i + 1]!.days - 1);
  return next;
}

export const channelOf = (f: Pick<FollowUp, 'phone' | 'email'>): 'WHATSAPP' | 'EMAIL' | null => (f.phone && whatsappHref(f.phone) ? 'WHATSAPP' : f.email ? 'EMAIL' : null);

/**
 * Opens the chat (or the mail) with the message in it, and says that this
 * step was sent. The server counts a step once, so it may be said again when
 * the signal was lost.
 */
export async function sendFollowUp(f: FollowUp): Promise<Written<{ followUp: FollowUp | null }> | null> {
  const channel = channelOf(f);
  if (!channel || !f.message) return null;
  const url = channel === 'WHATSAPP' ? whatsappHref(f.phone!, f.message)! : `mailto:${f.email}?body=${encodeURIComponent(f.message)}`;
  await Linking.openURL(url);
  return write(`/follow-ups/lead/${f.leadId}/sent`, { method: 'POST', json: { step: f.step, channel, note: f.message }, once: true });
}

export const startFollowUp = (leadId: string, lang: 'ar' | 'en') => write<{ followUp: FollowUp }>(`/follow-ups/lead/${leadId}`, { method: 'POST', json: { lang }, once: true });
export const stopFollowUp = (leadId: string, reason: 'replied' | 'manual') => write<{ followUp: FollowUp | null }>(`/follow-ups/lead/${leadId}/stop`, { method: 'POST', json: { reason }, once: true });
