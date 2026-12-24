// Copied from apps/web/lib/qr-art.ts by scripts/sync-web.mjs: change it there.
import { create } from 'qrcode/lib/core/qrcode';
import { contrast, mix } from './color';

/**
 * A card's QR code in the card's own look: its colour, the shape of its dots
 * and what stands in the middle. Kept in the card's theme under `qr`, and drawn
 * from here by the website, the app, its widget and the picture to print
 * (app/c/[slug]/qr), so one card has one code everywhere.
 */
export const QR_DOTS = ['round', 'square', 'dots'] as const;
export type QrDots = (typeof QR_DOTS)[number];
export const QR_INKS = ['card', 'black'] as const;
export type QrInk = (typeof QR_INKS)[number];
export const QR_MARKS = ['logo', 'photo', 'none'] as const;
export type QrMark = (typeof QR_MARKS)[number];
export interface QrLook {
  dots: QrDots;
  ink: QrInk;
  mark: QrMark;
}

const oneOf = <T extends string>(list: readonly T[], v: unknown): T => (list.includes(v as T) ? (v as T) : list[0]!);

export function qrLookOf(theme: Record<string, unknown> | null | undefined): QrLook {
  const q = (theme?.qr && typeof theme.qr === 'object' ? theme.qr : {}) as Record<string, unknown>;
  return { dots: oneOf(QR_DOTS, q.dots), ink: oneOf(QR_INKS, q.ink), mark: oneOf(QR_MARKS, q.mark) };
}

export const QR_BLACK = '#10141c';

/** The card's colour, deepened until a camera tells it from white in poor light. */
export function qrColor(ink: QrInk, accent: string): string {
  if (ink === 'black' || !/^#[0-9a-f]{6}$/i.test(accent)) return QR_BLACK;
  let color = accent.toLowerCase();
  while (contrast(color, '#ffffff') < 5) color = mix(color, '#000000', 0.06);
  return color;
}

/** What stands in the middle, of what the card has: its logo or its photo; empty for a whole code. */
export const qrMarkOf = (look: QrLook, has: { logo?: string | null; avatar?: string | null }): string => (look.mark === 'logo' ? has.logo : look.mark === 'photo' ? has.avatar : '') || '';

export interface QrArt {
  /** Its side, in dots; the paths are drawn on a square of this size. */
  size: number;
  /** All of it in one path, for one colour. */
  path: string;
  /** The side of the clear square in the middle, in dots; 0 for none. */
  gap: number;
}

const n = (v: number) => String(Math.round(v * 100) / 100);

/** A box with a radius for each corner (from the top left, clockwise), or the same box as a hole. */
function box(x: number, y: number, w: number, h: number, [a, b, c, d]: [number, number, number, number], hole = false): string {
  const arc = (r: number, dx: number, dy: number) => (r ? `a${n(r)} ${n(r)} 0 0 ${hole ? 0 : 1} ${n(dx)} ${n(dy)}` : '');
  if (hole) return `M${n(x + a)} ${n(y)}${arc(a, -a, a)}V${n(y + h - d)}${arc(d, d, d)}H${n(x + w - c)}${arc(c, c, -c)}V${n(y + b)}${arc(b, -b, -b)}z`;
  return `M${n(x + a)} ${n(y)}H${n(x + w - b)}${arc(b, b, b)}V${n(y + h - c)}${arc(c, -c, c)}H${n(x + d)}${arc(d, -d, -d)}V${n(y + a)}${arc(a, a, -a)}z`;
}

/** The code for some text. With a middle to clear it carries more spare dots, so what is covered can be made up. */
export function qrArt(text: string, dots: QrDots, marked: boolean): QrArt {
  const { modules } = create(text, { errorCorrectionLevel: marked ? 'H' : 'M' });
  const size = modules.size;
  // Odd, as the code's own side is, so it stands exactly in the middle.
  const gap = marked ? 2 * Math.round((size * 0.26 - 1) / 2) + 1 : 0;
  const from = (size - gap) / 2;
  const inGap = (v: number) => gap > 0 && v >= from && v < from + gap;
  const eyes = [
    [0, 0],
    [size - 7, 0],
    [0, size - 7],
  ] as const;
  const inEye = (x: number, y: number) => eyes.some(([ex, ey]) => x >= ex && x < ex + 7 && y >= ey && y < ey + 7);
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size && !!modules.get(y, x) && !inEye(x, y) && !(inGap(x) && inGap(y));

  const soft = dots !== 'square';
  const all = (r: number): [number, number, number, number] => [r, r, r, r];
  let path = eyes.map(([x, y]) => box(x, y, 7, 7, all(soft ? 2.2 : 0)) + box(x + 1, y + 1, 5, 5, all(soft ? 1.3 : 0), true) + box(x + 2, y + 2, 3, 3, all(soft ? 1 : 0))).join('');
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      if (!on(x, y)) continue;
      if (dots === 'dots') {
        // As wide as they go: a gap between them is what readers stumble on.
        path += `M${x} ${y + 0.5}a.5 .5 0 1 1 1 0a.5 .5 0 1 1 -1 0z`;
        continue;
      }
      let end = x;
      while (on(end + 1, y)) end++;
      // Rounded only where nothing touches it, so dots that meet run into one another.
      const r = (cx: number, dy: number) => (soft && !on(cx, y + dy) ? 0.5 : 0);
      path += box(x, y, end - x + 1, 1, [r(x, -1), r(end, -1), r(end, 1), r(x, 1)]);
      x = end;
    }
  return { size, path, gap };
}

/** The white edge a camera needs around a code, in dots. */
export const QR_EDGE = 4;

/** The code as a drawing of its own; `mark` is a data address, as a drawing opened as a picture loads nothing. */
export function qrSvg(art: QrArt, { color, side, edge = QR_EDGE, mark, photo = false }: { color: string; side: number; edge?: number; mark?: string | null; photo?: boolean }): string {
  const whole = art.size + edge * 2;
  const m = art.gap - 1.2;
  const at = (art.size - m) / 2;
  const middle = mark && art.gap ? `<clipPath id="m"><rect x="${n(at)}" y="${n(at)}" width="${n(m)}" height="${n(m)}" rx="${n(photo ? m / 2 : m * 0.14)}"/></clipPath><image clip-path="url(#m)" x="${n(at)}" y="${n(at)}" width="${n(m)}" height="${n(m)}" preserveAspectRatio="xMidYMid ${photo ? 'slice' : 'meet'}" href="${mark}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-edge} ${-edge} ${whole} ${whole}" width="${side}" height="${side}"><rect x="${-edge}" y="${-edge}" width="${whole}" height="${whole}" fill="#ffffff"/><path fill="${color}" d="${art.path}"/>${middle}</svg>`;
}
