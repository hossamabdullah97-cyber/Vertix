import { paletteFromImage } from './palette';

/** Opens a picture so its colours can be read; null when it cannot be (another site's, or not a picture). */
export function openPicture(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = src;
  });
}

/** A black or grey logo has no lively colour of its own: it gets a charcoal that carries white words. */
const PLAIN = '#2B2E33';
const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/**
 * Leaves out what is only an edge: a colour lying between two stronger ones,
 * or between a stronger one and the white around it.
 */
export function unblended(colors: string[]): string[] {
  const kept: number[][] = [];
  return colors.filter((hex) => {
    const c = channels(hex);
    const ends = [...kept, [255, 255, 255]];
    const between = ends.some((a, i) =>
      ends.slice(i + 1).some((b) => {
        const ab = b.map((v, k) => v - a[k]!);
        const long = ab.reduce((n, v) => n + v * v, 0);
        const at = long ? ab.reduce((n, v, k) => n + v * (c[k]! - a[k]!), 0) / long : 0;
        return at > 0.12 && at < 0.88 && Math.hypot(...c.map((v, k) => v - (a[k]! + ab[k]! * at))) < 34;
      }),
    );
    if (!between) kept.push(c);
    return !between;
  });
}

/** The colours of a logo, the main one first; the blur between two of them is not one. */
export async function logoColors(src: string): Promise<string[]> {
  const el = await openPicture(src);
  if (!el) return [];
  const found = unblended(paletteFromImage(el, 6, 0.03)).slice(0, 4).map((c) => c.toUpperCase());
  return found.length ? found : [PLAIN];
}

/**
 * The logo as one colour on nothing, to be repeated or tinted: how solid each
 * point is follows how dark it was, so a logo on a white square loses the
 * square and keeps its drawing.
 */
export async function logoMark(src: string): Promise<File | null> {
  const el = await openPicture(src);
  if (!el || !el.naturalWidth) return null;
  const canvas = document.createElement('canvas');
  const z = 320 / Math.max(el.naturalWidth, el.naturalHeight);
  canvas.width = Math.max(1, Math.round(el.naturalWidth * z));
  canvas.height = Math.max(1, Math.round(el.naturalHeight * z));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  try {
    ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    solidify(data.data);
    ctx.putImageData(data, 0, 0);
  } catch {
    return null;
  }
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  return blob && new File([blob], 'mark.png', { type: 'image/png' });
}

/** Every point black, as solid as it was dark; the darkest becomes fully solid. */
export function solidify(px: Uint8ClampedArray) {
  let most = 0;
  const solid = new Float32Array(px.length / 4);
  for (let i = 0; i < px.length; i += 4) {
    const s = (1 - (0.3 * px[i]! + 0.59 * px[i + 1]! + 0.11 * px[i + 2]!) / 255) * px[i + 3]!;
    solid[i / 4] = s;
    if (s > most) most = s;
  }
  for (let i = 0; i < px.length; i += 4) {
    px[i] = px[i + 1] = px[i + 2] = 0;
    // A white logo on nothing has no dark in it: its own shape is the drawing.
    px[i + 3] = most > 12 ? (solid[i / 4]! / most) * 255 : px[i + 3]!;
  }
}
