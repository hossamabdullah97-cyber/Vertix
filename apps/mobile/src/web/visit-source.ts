// Copied from apps/web/lib/visit-source.ts by scripts/sync-web.mjs: change it there.
/** The ways this app hands a card out that say so in its address (`?via=`). */
export const VIAS = ['qr', 'signature', 'video'] as const;
export type Via = (typeof VIAS)[number];
export const isVia = (v: unknown): v is Via => VIAS.includes(v as Via);

/**
 * Where a visit came from, for "Where visitors come from": how the owner gave
 * the card out when its address says ("Met someone", an email signature),
 * otherwise the site that linked to it. Its name only, never the page.
 */
export function visitSource(at: { search: string; hostname: string }, referrer: string): { via?: string; from?: string } | undefined {
  const via = new URLSearchParams(at.search).get('via');
  if (isVia(via)) return { via };
  try {
    const { protocol, hostname } = new URL(referrer);
    const from = hostname.replace(/^www\./, '').slice(0, 100);
    if (/^https?:$/.test(protocol) && from && hostname !== at.hostname) return { from };
  } catch {
    // opened directly, or from an app
  }
  return undefined;
}
