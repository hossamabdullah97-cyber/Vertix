import { contactFromQr, type CardContact } from '@/web/card-text';
import { API_BASE, WEB_BASE } from './config';

/** A card of ours in a code: its address, and what opened it is left out of it. */
export function slugOf(text: string, web = WEB_BASE): string | null {
  try {
    const url = new URL(text.trim());
    return url.origin === new URL(web).origin ? (/^\/c\/([^/]+)\/?$/.exec(url.pathname)?.[1] ?? null) : null;
  } catch {
    return null;
  }
}

/**
 * Who a QR code is: a contact written in it, or the person whose card with
 * us it opens. Any other link is kept as their website; anything else, null.
 */
export async function personFromCode(text: string): Promise<CardContact | null> {
  const plain = contactFromQr(text);
  const slug = slugOf(text);
  if (!slug) return plain;
  try {
    const res = await fetch(`${API_BASE}/c/${slug}/vcard`);
    if (!res.ok) return plain;
    const who = contactFromQr(await res.text());
    return who ? { ...who, website: `${WEB_BASE}/c/${slug}` } : plain;
  } catch {
    return plain;
  }
}
