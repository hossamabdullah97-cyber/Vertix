import sharp from 'sharp';
import { cut, readPart } from './cut';

/** Four bands, red at the top to yellow at the foot; `orientation` as a phone held upright writes it. */
async function photo(orientation?: number) {
  const bands = ['#d02020', '#20a040', '#2040d0', '#e0c020'].map((background, i) => ({ input: { create: { width: 600, height: 200, channels: 3 as const, background } }, top: i * 200, left: 0 }));
  const png = await sharp({ create: { width: 600, height: 800, channels: 3, background: '#000' } }).composite(bands).png().toBuffer();
  // Orientation 6: the sensor lay on its side, so the stored picture is turned back.
  const lying = orientation === 6 ? await sharp(png).rotate(-90).png().toBuffer() : png;
  return sharp(lying).withMetadata(orientation ? { orientation } : {}).jpeg({ quality: 95 }).toBuffer();
}
const middleOf = async (b: Buffer, y: number) => {
  const { data, info } = await sharp(b).raw().toBuffer({ resolveWithObject: true });
  const i = (Math.floor(y * (info.height - 1)) * info.width + Math.floor(info.width / 2)) * info.channels;
  return ['red', 'green', 'blue', 'yellow'][[[208, 32, 32], [32, 160, 64], [32, 64, 208], [224, 192, 32]].findIndex((c) => c.every((v, k) => Math.abs(v - data[i + k]!) < 24))];
};

describe('cutting a photo to its frame', () => {
  it('reads the part, and nothing else', () => {
    expect(readPart('0,0.125,1,0.75')).toEqual({ x: 0, y: 0.125, w: 1, h: 0.75 });
    for (const bad of ['', '0,0,1', '0,0,1,1,1', '0,0,0,1', '-1,0,1,1', '0,0,2,1', 'a,b,c,d']) expect(readPart(bad)).toBeNull();
  });
  it.each([[undefined], [6]])('keeps the part that was framed, the way the photo is seen (orientation %s)', async (orientation) => {
    const out = (await cut(await photo(orientation), { x: 0, y: 0, w: 1, h: 0.75 }))!;
    const meta = await sharp(out).metadata();
    expect([meta.format, meta.width, meta.height, meta.orientation, meta.exif]).toEqual(['jpeg', 600, 600, undefined, undefined]);
    expect([await middleOf(out, 0.1), await middleOf(out, 0.5), await middleOf(out, 0.95)]).toEqual(['red', 'green', 'blue']);
  });
  it('is no larger than a card needs, and never outside the photo', async () => {
    const big = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: '#808080' } }).jpeg().toBuffer();
    expect(await sharp((await cut(big, { x: 0.5, y: 0.5, w: 1, h: 1 }))!).metadata()).toMatchObject({ width: 1400, height: 1050 });
  });
});
