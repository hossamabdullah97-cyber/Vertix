/** The part of a photo to keep, in shares of its width and height as it is seen. */
export interface Part {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** The longer side of what is kept. */
const SIDE = 1400;

/** "x,y,w,h", each from 0 to 1; null when it is anything else. */
export function readPart(raw: string): Part | null {
  const [x, y, w, h, ...rest] = raw.split(',').map(Number);
  if (rest.length || [x, y, w, h].some((v) => v === undefined || !Number.isFinite(v) || v < 0 || v > 1) || !w || !h) return null;
  return { x: x!, y: y!, w, h };
}

/**
 * Cuts that part out, the right way up, as a JPEG of a sensible size with
 * nothing of the phone's in it (where it was taken, on what). Null when this
 * machine has no image library: the photo is then kept as it came.
 */
export async function cut(bytes: Buffer, part: Part): Promise<Buffer | null> {
  let sharp: (typeof import('sharp'))['default'];
  try {
    sharp = (await import('sharp')).default;
  } catch {
    return null;
  }
  const { autoOrient } = await sharp(bytes).metadata();
  const [W, H] = [autoOrient.width, autoOrient.height];
  const left = Math.min(W - 1, Math.round(part.x * W));
  const top = Math.min(H - 1, Math.round(part.y * H));
  const width = Math.max(1, Math.min(W - left, Math.round(part.w * W)));
  const height = Math.max(1, Math.min(H - top, Math.round(part.h * H)));
  return sharp(bytes).autoOrient().extract({ left, top, width, height }).resize({ width: SIDE, height: SIDE, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 88 }).toBuffer();
}
