import { lookOf as readLook, type Look } from '@/web/look';
import type { CardRow } from './cards';

/** A card as the API gives it; the rules for what it holds and how it looks are the website's own (src/web). */

export interface CardAction {
  id: string;
  type: string;
  order: number;
  isActive: boolean;
  config: Record<string, unknown>;
}

export interface CardSection {
  id: string;
  type: string;
  order: number;
  isVisible: boolean;
  content: Record<string, unknown>;
}

export interface FullCard extends CardRow {
  templateId: string;
  theme: Record<string, unknown> | null;
  sections?: CardSection[];
  actions?: CardAction[];
}

export const IDENTITY_KEYS = ['fullName', 'title', 'company', 'avatar', 'coverImage'] as const;
export type Identity = Record<(typeof IDENTITY_KEYS)[number], string>;

/** Who a card is for, as its picture in the lists shows them. */
export function identityOf(card: Pick<CardRow, 'vcardData'>): Identity {
  const v = card.vcardData ?? {};
  const out = Object.fromEntries(IDENTITY_KEYS.map((k) => [k, typeof v[k] === 'string' ? v[k] : ''])) as Identity;
  // Older cards kept the job title under `org`.
  if (!out.title && typeof v.org === 'string') out.title = v.org;
  return out;
}

export const lookOf = (card: Pick<FullCard, 'theme' | 'vcardData'>): Look => readLook(card.theme, card.vcardData);

/** A colour's brightness (0 dark – 1 light), to put readable text on it. */
export function lightness(hex: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return 0;
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

/** A phone number or an address kept left to right inside Arabic text (Unicode isolates), so "+20 …" keeps its plus in front. */
export const ltr = (s: string) => `\u2066${s}\u2069`;
