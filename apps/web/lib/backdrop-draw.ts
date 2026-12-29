import { existsSync } from 'node:fs';
import path from 'node:path';
import type { OverlayOptions } from 'sharp';
import { BACKDROP_SIZE, type BackdropOptions, type BackdropStyle } from './backdrop';
import { contrast, mix } from './color';
import { QR_EDGE, qrArt, qrColor, type QrLook } from './qr-art';

type Sharp = (typeof import('sharp'))['default'];
const { width: W, height: H } = BACKDROP_SIZE;
/** Kept clear at every edge: some calls trim a little. */
const EDGE = 104;
const TILE = 348;
const BLUE = '#1557e6';

export interface BackdropFace {
  name: string;
  job: string;
  company: string;
  /** The card's colour. */
  accent: string;
  rtl: boolean;
  qr: QrLook;
  /** What the code opens, and the address a person can type. */
  url: string;
  link: string;
  cta: string;
  logo: Buffer | null;
  photo: Buffer | null;
}

/** The colour itself where white is read on it, else deepened until it is. */
function deep(color: string): string {
  let c = /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : BLUE;
  while (contrast(c, '#ffffff') < 4.8) c = mix(c, '#000000', 0.06);
  return c;
}

const n = (v: number) => String(Math.round(v * 10) / 10);
const svg = (inside: string, w: number = W, h: number = H) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inside}</svg>`);

/** The wall behind the person. Light from above, deeper at the foot, and wide rings leaving the code's corner. */
export function wall(style: BackdropStyle, accent: string, codeLeft: boolean): string {
  const base = deep(accent);
  const [top, mid, foot, ring, strength] =
    style === 'light' ? ['#f6f8fb', '#eceff4', mix('#dfe4ec', base, 0.1), base, 0.09] : style === 'dark' ? [mix('#1b2130', base, 0.14), '#141822', '#0b0e15', mix(base, '#ffffff', 0.35), 0.13] : [mix(base, '#ffffff', 0.16), base, mix(base, '#000000', 0.42), '#ffffff', 0.12];
  const cx = codeLeft ? 0 : W;
  const rings = Array.from({ length: 9 }, (_, i) => `<circle cx="${cx}" cy="0" r="${420 + i * 190}" fill="none" stroke="${ring}" stroke-opacity="${n(strength * 10) === '0' ? 0.1 : strength}" stroke-width="2"/>`).join('');
  const glow = style === 'color' ? '' : `<radialGradient id="g" cx="${codeLeft ? 1 : 0}" cy="1" r="0.9"><stop offset="0" stop-color="${base}" stop-opacity="${style === 'light' ? 0.16 : 0.34}"/><stop offset="1" stop-color="${base}" stop-opacity="0"/></radialGradient>`;
  return `<defs><linearGradient id="w" x1="${codeLeft ? 1 : 0}" y1="0" x2="${codeLeft ? 0.3 : 0.7}" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="0.5" stop-color="${mid}"/><stop offset="1" stop-color="${foot}"/></linearGradient>${glow}</defs><rect width="${W}" height="${H}" fill="url(#w)"/>${glow ? `<rect width="${W}" height="${H}" fill="url(#g)"/>` : ''}${rings}`;
}

const FONTS = { bold: ['IBMPlexSansArabic-SemiBold.ttf', 'IBM Plex Sans Arabic SemiBold,'], plain: ['IBMPlexSansArabic-Regular.ttf', 'IBM Plex Sans Arabic,'] } as const;
/** The site is started from its own folder, or from the project's. */
const fontFile = (name: string) => [path.join(process.cwd(), 'assets/fonts', name), path.join(process.cwd(), 'apps/web/assets/fonts', name)].find((p) => existsSync(p));

const escape = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

interface Drawn {
  input: Buffer;
  width: number;
  height: number;
}
/** One line of words, joined and ordered as Arabic is written; smaller when it is long, and cut only after that. */
async function line(sharp: Sharp, words: string, o: { size: number; color: string; weight: keyof typeof FONTS; max: number }): Promise<Drawn> {
  const [file, font] = FONTS[o.weight];
  const draw = async (text: string, size: number): Promise<Drawn> => {
    const { data, info } = await sharp({ text: { text: `<span foreground="${o.color}" size="${Math.round(size * 1000)}">${escape(text)}</span>`, font, fontfile: fontFile(file), rgba: true, dpi: 72, wrap: 'none' } })
      .png()
      .toBuffer({ resolveWithObject: true });
    return { input: data, width: info.width, height: info.height };
  };
  let text = words;
  let size = o.size;
  let got = await draw(text, size);
  if (got.width > o.max) got = await draw(text, (size = Math.max(o.size * 0.62, (o.size * o.max) / got.width)));
  while (got.width > o.max && text.length > 8) got = await draw((text = `${text.slice(0, Math.min(text.length - 2, Math.floor((text.length * o.max) / got.width))).trimEnd()}…`), size);
  return got;
}

/** Two halves of a long name, as even as its words allow. */
export function halves(words: string): [string, string] | null {
  const all = words.trim().split(/\s+/);
  if (all.length < 2) return null;
  const cuts = all.slice(1).map((_, i) => [all.slice(0, i + 1).join(' '), all.slice(i + 1).join(' ')] as [string, string]);
  return cuts.reduce((best, c) => (Math.max(c[0].length, c[1].length) < Math.max(best[0].length, best[1].length) ? c : best));
}

/** The name in one line, or in two of one size where one would make it small. */
async function nameLines(sharp: Sharp, name: string, o: { size: number; color: string; max: number }): Promise<Drawn[]> {
  const as = { ...o, weight: 'bold' as const };
  const free = { ...as, max: Infinity };
  const one = await line(sharp, name, free);
  if (one.width <= o.max) return [one];
  const two = one.width > o.max * 1.12 ? halves(name) : null;
  if (!two) return [await line(sharp, name, as)];
  const wide = Math.max(...(await Promise.all(two.map((w) => line(sharp, w, free)))).map((d) => d.width));
  const size = Math.max(o.size * 0.62, Math.min(o.size * 0.92, (o.size * o.max) / wide));
  return Promise.all(two.map((w) => line(sharp, w, { ...as, size })));
}

/** The whole picture, as a PNG. */
export async function drawBackdrop(sharp: Sharp, face: BackdropFace, o: BackdropOptions): Promise<Buffer> {
  // The name stands where reading starts, the code across from it.
  const nameLeft = face.rtl === o.swap;
  const style = o.style === 'photo' && !face.photo ? 'color' : o.style;
  const ink = style === 'light' ? '#10141c' : '#ffffff';
  const quiet = style === 'light' ? '#4b5361' : mix('#ffffff', style === 'dark' ? '#141822' : deep(face.accent), 0.14);
  const show = (part: 'logo' | 'job' | 'link') => !o.hide.includes(part);
  const layers: OverlayOptions[] = [];

  const ground =
    style === 'photo'
      ? await sharp(face.photo!)
          .rotate()
          .resize(W, H, { fit: 'cover' })
          // Out of focus, as a room behind someone is.
          .blur(9)
          .composite([{ input: svg('<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#080c16" stop-opacity="0.72"/><stop offset="0.55" stop-color="#080c16" stop-opacity="0.34"/><stop offset="1" stop-color="#080c16" stop-opacity="0.5"/></linearGradient></defs><rect width="1920" height="1080" fill="url(#s)"/>') }])
          .png()
          .toBuffer()
      : svg(wall(style, face.accent, !nameLeft));

  // ---- who
  const max = 600;
  const put = (d: Drawn, y: number) => layers.push({ input: d.input, left: Math.round(nameLeft ? EDGE : W - EDGE - d.width), top: Math.round(y) });
  let y = EDGE;
  if (show('logo') && face.logo) {
    const side = 116;
    const mark = await sharp(face.logo).rotate().resize(side - 28, side - 28, { fit: 'contain', background: '#ffffff00' }).png().toBuffer();
    const left = nameLeft ? EDGE : W - EDGE - side;
    layers.push({ input: svg(`<rect width="${side}" height="${side}" rx="30" fill="#ffffff"/>`, side, side), left, top: y }, { input: mark, left: left + 14, top: y + 14 });
    y += side + 34;
  }
  for (const d of await nameLines(sharp, face.name, { size: 68, color: ink, max })) {
    put(d, y);
    y += Math.max(d.height, 62) + 14;
  }
  y += 10;
  if (show('job'))
    for (const words of [face.job, face.company].filter(Boolean)) {
      const d = await line(sharp, words, { size: 35, color: quiet, weight: 'plain', max });
      put(d, y);
      y += Math.max(d.height, 36) + 16;
    }

  // ---- the code, plain in the middle: a call squeezes the picture, and a whole code survives it best
  const art = qrArt(face.url, face.qr.dots, false);
  const left = nameLeft ? W - EDGE - TILE : EDGE;
  const pad = 12;
  const whole = art.size + QR_EDGE;
  layers.push({
    input: svg(`<rect width="${TILE}" height="${TILE}" rx="34" fill="#ffffff"/><svg x="${pad}" y="${pad}" width="${TILE - pad * 2}" height="${TILE - pad * 2}" viewBox="${-QR_EDGE / 2} ${-QR_EDGE / 2} ${whole} ${whole}"><path fill="${qrColor(face.qr.ink, face.accent)}" d="${art.path}"/></svg>`, TILE, TILE),
    left,
    top: EDGE,
  });
  const center = (d: Drawn, top: number) => layers.push({ input: d.input, left: Math.round(left + (TILE - d.width) / 2), top: Math.round(top) });
  // Under the code and no wider than it, so nothing nears the edge a call may trim.
  let under = EDGE + TILE + 24;
  const cta = await line(sharp, face.cta, { size: 28, color: ink, weight: 'bold', max: TILE });
  center(cta, under);
  under += Math.max(cta.height, 28) + 14;
  if (show('link')) {
    const as = { size: 23, color: quiet, weight: 'plain' as const };
    const whole = await line(sharp, face.link, { ...as, max: Infinity });
    // A long address breaks where its path starts, as addresses do.
    const cut = face.link.indexOf('/');
    const lines = whole.width <= TILE || cut < 1 ? [await line(sharp, face.link, { ...as, max: TILE })] : await Promise.all([face.link.slice(0, cut), face.link.slice(cut)].map((w) => line(sharp, w, { ...as, max: TILE })));
    for (const d of lines) {
      center(d, under);
      under += Math.max(d.height, 22) + 8;
    }
  }

  return sharp(ground).composite(layers).png({ compressionLevel: 8 }).toBuffer();
}
