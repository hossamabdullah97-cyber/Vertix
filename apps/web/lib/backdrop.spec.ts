import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import jsQR from 'jsqr';
import { BACKDROP_CTA, BACKDROP_DEFAULT, BACKDROP_SIZE, backdropOptions, backdropPath, backdropStyles, backdropVersion, readBackdropOptions } from './backdrop';
import { drawBackdrop, halves, type BackdropFace } from './backdrop-draw';
import { buildProfile } from './profile';

const face: BackdropFace = { name: 'منى عادل', job: 'مهندسة <معمارية>', company: 'Nile & Sons', accent: '#ffd400', rtl: true, qr: { dots: 'round', ink: 'card', mark: 'logo' }, url: 'https://app.example.com/c/mona-adel-1234?via=video', link: 'app.example.com/c/mona-adel-1234', cta: BACKDROP_CTA.ar, logo: null, photo: null };
/** The code as whoever is on the other side of the call gets it: smaller, and squeezed. */
async function read(png: Buffer, width: number) {
  const { data, info } = await sharp(await sharp(png).resize(width).jpeg({ quality: 60 }).toBuffer()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const got = jsQR(new Uint8ClampedArray(data), info.width, info.height);
  return got && { says: got.data, left: got.location.topLeftCorner.x < info.width / 2 };
}

describe('the background for a video call', () => {
  it('keeps only choices it knows', () => {
    expect(backdropOptions({ style: 'neon', hide: 'logo,name,qr', swap: '1' })).toEqual({ style: 'color', hide: ['logo'], swap: true });
    expect(readBackdropOptions('not json')).toEqual(BACKDROP_DEFAULT);
    expect(readBackdropOptions(null)).toEqual(BACKDROP_DEFAULT);
    expect(readBackdropOptions('{"style":"dark","hide":["link"],"swap":false}')).toEqual({ style: 'dark', hide: ['link'], swap: false });
  });

  it('says its choices in its address, and reads them back', () => {
    const o = { style: 'photo' as const, hide: ['logo' as const, 'job' as const], swap: true };
    const at = new URL(backdropPath('mona adel', o, { lang: 'ar', width: 1280, v: 'x1' }), 'https://a.b');
    expect(at.pathname).toBe('/c/mona%20adel/backdrop');
    expect(backdropOptions(Object.fromEntries(at.searchParams))).toEqual(o);
    expect(at.searchParams.has('save')).toBe(false);
    expect(backdropPath('m', BACKDROP_DEFAULT, { save: true })).toBe('/c/m/backdrop?style=color&save=1');
  });

  it('offers the cover photo when the card has one, and is another picture when the card changes', () => {
    const card = (vcardData: Record<string, unknown>, theme: Record<string, unknown> = {}) => buildProfile({ slug: 'm', theme, vcardData: { fullName: 'Mona', ...vcardData }, sections: [], actions: [], paymentLinks: [], brand: null });
    expect(backdropStyles(card({ coverImage: 'https://x.y/z.jpg' }))).toContain('photo');
    expect(backdropStyles({ coverImage: '' })).not.toContain('photo');
    expect(backdropVersion(card({ title: 'Architect' }))).not.toBe(backdropVersion(card({ title: 'Engineer' })));
  });

  it('breaks a long name as evenly as its words allow', () => {
    expect(halves('Christopher Alexander Montgomery-Smythe')).toEqual(['Christopher Alexander', 'Montgomery-Smythe']);
    expect(halves('Mona')).toBeNull();
  });

  it('is drawn full size, with a code that reads after a call has squeezed it', async () => {
    const png = await drawBackdrop(sharp, face, BACKDROP_DEFAULT);
    expect(await sharp(png).metadata()).toMatchObject({ format: 'png', ...BACKDROP_SIZE });
    // An Arabic name stands on the right, so the code is on the left.
    expect(await read(png, 1280)).toEqual({ says: face.url, left: true });
    expect(await read(png, 960)).toEqual({ says: face.url, left: true });
  });

  it.each(['light', 'dark', 'photo'] as const)('reads on the %s look too, on either side', async (style) => {
    const photo = await sharp({ create: { width: 800, height: 500, channels: 3, background: '#d8c7ae' } }).jpeg().toBuffer();
    const png = await drawBackdrop(sharp, { ...face, photo }, { style, hide: ['link'], swap: true });
    expect(await read(png, 1280)).toEqual({ says: face.url, left: false });
  });
});
