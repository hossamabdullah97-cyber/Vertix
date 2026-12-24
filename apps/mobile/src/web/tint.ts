// Copied from apps/web/lib/tint.ts by scripts/sync-web.mjs: change it there.
/** Card colours at the size of a screen: still theirs, but white words on them can always be read. */

const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;
const linear = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** White's contrast on a colour (WCAG). */
export function whiteOn(color: string): number {
  const m = hex.exec(color);
  if (!m) return 21;
  const [r, g, b] = [1, 2, 3].map((i) => linear(parseInt(m[i]!, 16) / 255)) as [number, number, number];
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

/** The colour itself when white reads on it (4.5:1), else the same colour deepened until it does. */
export function ground(color: string, fallback: string): string {
  const m = hex.exec(color);
  if (!m) return fallback;
  let rgb = [1, 2, 3].map((i) => parseInt(m[i]!, 16));
  const write = () => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  while (whiteOn(write()) < 4.5) rgb = rgb.map((v) => v * 0.94);
  return write();
}

/** A colour as light falls on it: brighter, itself, and deep in the shade. */
export function shades(color: string): [string, string, string] {
  const m = hex.exec(color);
  const rgb = m ? [1, 2, 3].map((i) => parseInt(m[i]!, 16)) : [21, 87, 230];
  const to = (target: number, by: number) => `#${rgb.map((v) => Math.round(v + (target - v) * by).toString(16).padStart(2, '0')).join('')}`;
  return [to(255, 0.24), to(0, 0), to(0, 0.45)];
}
