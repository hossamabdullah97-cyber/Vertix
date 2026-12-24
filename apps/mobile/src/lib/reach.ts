import { Linking } from 'react-native';
import { whatsappHref, type Lead } from './crm';
import { write, type Written } from './outbox';

export type Channel = 'CALL' | 'WHATSAPP' | 'EMAIL';

/** The ways a person can be reached, the likeliest to be answered first. */
export function channelsOf(l: Pick<Lead, 'phone' | 'email'>): Channel[] {
  return [l.phone && whatsappHref(l.phone) ? 'WHATSAPP' : null, l.phone ? 'CALL' : null, l.email ? 'EMAIL' : null].filter((x): x is Channel => !!x);
}

const hrefOf = (l: Pick<Lead, 'phone' | 'email'>, channel: Channel, text?: string) =>
  channel === 'CALL' ? (l.phone ? `tel:${l.phone}` : null) : channel === 'EMAIL' ? (l.email ? `mailto:${l.email}${text ? `?body=${encodeURIComponent(text)}` : ''}` : null) : whatsappHref(l.phone ?? '', text);

/**
 * Opens the call or the chat, and writes it on the lead: the follow-up
 * reminders wait for that. Throws when the phone has nothing to open it with.
 */
export async function reachOut(l: Pick<Lead, 'id' | 'phone' | 'email'>, channel: Channel, text?: string, onLogged?: (r: Written<unknown>) => void): Promise<void> {
  const url = hrefOf(l, channel, text);
  if (!url) return;
  void write(`/leads/${l.id}/contact`, { method: 'POST', json: { channel } })
    .then((r) => onLogged?.(r))
    .catch(() => undefined);
  await Linking.openURL(url);
}
