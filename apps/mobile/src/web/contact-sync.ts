// Copied from apps/web/lib/contact-sync.ts by scripts/sync-web.mjs: change it there.
import type { CardAction } from './client';
import type { LinkKind } from './link-kinds';

/** The same number, however it is spaced or prefixed ("0100…" and "+20 100…"). */
export function sameNumber(a: string, b: string): boolean {
  const bare = (v: string) => v.replace(/\D/g, '').replace(/^00/, '').replace(/^20(?=1[0125]\d{8}$)/, '').replace(/^0(?=1[0125]\d{8}$)/, '');
  return !!bare(a) && bare(a) === bare(b);
}
const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The saved contact after one button is changed on its own: the number or
 * email in it follows when it was the one that button held.
 */
export function contactAfter(vcard: Record<string, unknown>, actions: CardAction[], action: CardAction | undefined, kind: LinkKind, config: Record<string, unknown>): Record<string, string> {
  const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  if (kind.type === 'CALL' || kind.type === 'WHATSAPP') {
    const next = s(config.phone);
    const saved = s(vcard.phone);
    if (!next || next === saved) return {};
    if (!saved) return { phone: next };
    // Another button may still hold the saved number: a Call beside this WhatsApp.
    const elsewhere = actions.some((a) => a.id !== action?.id && a.type === 'CALL' && sameNumber(s(a.config.phone), saved));
    return action && sameNumber(s(action.config.phone), saved) && !elsewhere ? { phone: next } : {};
  }
  if (kind.type === 'EMAIL') {
    const next = s(config.email);
    const saved = s(vcard.email);
    if (!next || next === saved) return {};
    return !saved || (action && sameText(s(action.config.email), saved)) ? { email: next } : {};
  }
  return {};
}
