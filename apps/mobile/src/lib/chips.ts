import { api, publicApi } from './api';
import { TAP_BASE } from './config';

/** Same rule as normalizeUid in @vertex/shared: hex serials as "04:A1:B2…". */
export function normalizeUid(raw: string): string {
  const value = raw.trim();
  const hex = value.replace(/[\s:-]/g, '');
  if (/^[0-9a-f]+$/i.test(hex) && hex.length >= 8 && hex.length % 2 === 0) return hex.toUpperCase().match(/../g)!.join(':');
  return value;
}

/** What a chip with this serial carries: the same address the web's chip programmer writes. */
export const tapUrl = (uid: string) => `${TAP_BASE}/t/${normalizeUid(uid).replace(/:/g, '')}`;

export interface ChipCard {
  id: string;
  slug: string;
  name: string;
  isPublished: boolean;
}
export interface LinkResult {
  /** linked: done now · already: it opened this card before · other: nothing done, it opens `other`. */
  state: 'linked' | 'already' | 'other';
  card: ChipCard;
  other?: ChipCard;
}

/** Adds the chip if it is new here and points it at the card; one that opens another card is left until `replace`. */
export function linkChip(uid: string, cardId: string, replace = false) {
  return api<LinkResult>('/nfc/tags/link', { method: 'POST', json: { uid: normalizeUid(uid), cardId, ...(replace ? { replace } : {}) } });
}

/** Two spellings of one address: a chip may hold it with another case or a last slash. */
export const sameUrl = (a: string | null, b: string) => !!a && a.replace(/\/+$/, '').toLowerCase() === b.replace(/\/+$/, '').toLowerCase();

export interface Resolution {
  tagUid: string;
  cardSlug: string;
  redirectUrl: string;
  state?: 'ok' | 'new' | 'unassigned';
}

/** Which card a chip opens, as anyone tapping it would see. */
export function resolveTag(uid: string) {
  return publicApi<Resolution>(`/t/${encodeURIComponent(normalizeUid(uid))}/resolve`);
}
