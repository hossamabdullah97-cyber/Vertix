/** The ways the app hands a card out that say so in its address, `?via=` (apps/web/lib/visit-source.ts). */
export const CARD_VIAS = ['qr', 'signature', 'video'] as const;
export type CardVia = (typeof CARD_VIAS)[number];
