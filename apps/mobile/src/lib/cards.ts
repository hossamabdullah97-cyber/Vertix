import { WEB_BASE } from './config';

export interface CardRow {
  id: string;
  slug: string;
  isPublished: boolean;
  vcardData: Record<string, unknown> | null;
  ownerId: string;
}

/** The name a card goes by: the person on it, else its address. */
export function cardName(c: Pick<CardRow, 'slug' | 'vcardData'>): string {
  const v = c.vcardData ?? {};
  const name = [v.fullName, v.name, [v.firstName, v.lastName].filter(Boolean).join(' ')].find((x) => typeof x === 'string' && x.trim());
  return typeof name === 'string' ? name.trim() : c.slug;
}

type Bare = { isPublished: boolean; theme: unknown; vcardData: unknown; sections?: unknown[]; actions?: unknown[] };

/** A card made and then left with nothing done to it: `made` is how it was handed over. */
export const untouched = (now: Bare, made: Bare) => !now.isPublished && !now.actions?.length && !now.sections?.length && JSON.stringify([now.theme, now.vcardData]) === JSON.stringify([made.theme, made.vcardData]);

/** One's own cards in the order they are leafed through: those people can open, then the drafts. */
export const inOrder = <T extends { isPublished: boolean }>(cards: T[]): T[] => [...cards.filter((x) => x.isPublished), ...cards.filter((x) => !x.isPublished)];

/** A card's address for its owner to look at: the browser that opens it is theirs, and is not counted as a visitor. */
export const asOwner = (url: string) => (/\/c\/[^/?#]+(\?|$)/.test(url) ? `${url}${url.includes('?') ? '&' : '?'}own=1` : url);

/** The card's public page: what its QR code and its link open. */
export function cardUrl(slug: string): string {
  return `${WEB_BASE}/c/${slug}`;
}
