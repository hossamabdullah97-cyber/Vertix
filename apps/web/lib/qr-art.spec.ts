import jsQR from 'jsqr';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { contrast } from './color';
import { DESIGNS } from './look';
import { QR_BLACK, QR_DOTS, qrArt, qrColor, qrLookOf, qrMarkOf, qrSvg } from './qr-art';

const URL_ = 'https://app.vertexleatherco.com/c/hossam-beht?via=qr';
/** A picture that hides all of the middle: the hardest logo to read through. */
const LOGO = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#111"/></svg>').toString('base64')}`;

/** What a camera reads off it: small, a little out of focus and in dim light. */
async function read(svg: string, side = 260): Promise<string | undefined> {
  const { data, info } = await sharp(Buffer.from(svg)).resize(side, side).blur(0.8).linear(0.62, 20).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data;
}

describe('the code of a card', () => {
  it('is read in every shape, whole and with a logo in the middle', async () => {
    for (const dots of QR_DOTS)
      for (const mark of [null, LOGO])
        for (const url of [URL_, 'https://app.vertexleatherco.com/c/a?via=qr', `https://app.vertexleatherco.com/c/${'long-name-'.repeat(5)}?via=qr`])
          // Loose circles are where this reader, weaker than a phone's, misses one size or another.
          for (const side of dots === 'dots' ? [260] : [180, 260, 480])
            expect(await read(qrSvg(qrArt(url, dots, !!mark), { color: QR_BLACK, side: 800, mark }), side), `${dots} ${mark ? 'logo' : 'whole'} ${url.length} at ${side}`).toBe(url);
  });

  it('is read in the colour of every ready design', async () => {
    for (const accent of [...new Set(DESIGNS.map((d) => d.look.accent!)), '#ffffff', '#ffff00', '#00ffcc']) {
      const color = qrColor('card', accent);
      expect(contrast(color, '#ffffff')).toBeGreaterThanOrEqual(5);
      expect(await read(qrSvg(qrArt(URL_, 'round', true), { color, side: 800, mark: LOGO })), accent).toBe(URL_);
    }
  });

  it('keeps a colour deep enough as it is, and is black for one it does not know', () => {
    expect(qrColor('card', '#1557E6')).toBe('#1557e6');
    expect(qrColor('black', '#1557E6')).toBe(QR_BLACK);
    expect(qrColor('card', 'red')).toBe(QR_BLACK);
  });

  it('clears the exact middle, and only when something stands there', () => {
    const { size, gap } = qrArt(URL_, 'round', true);
    expect((size - gap) % 2).toBe(0);
    expect((gap * gap) / (size * size)).toBeLessThan(0.08);
    expect(qrArt(URL_, 'round', false).gap).toBe(0);
  });
});

describe('the look kept with the card', () => {
  it('starts in the card’s colour, with its logo', () => {
    expect(qrLookOf(null)).toEqual({ dots: 'round', ink: 'card', mark: 'logo' });
    expect(qrLookOf({ qr: { dots: 'stars', ink: 'black', mark: 'photo' } })).toEqual({ dots: 'round', ink: 'black', mark: 'photo' });
  });

  it('leaves the code whole when the card has no such picture', () => {
    expect(qrMarkOf({ dots: 'round', ink: 'card', mark: 'logo' }, { logo: null, avatar: 'a.jpg' })).toBe('');
    expect(qrMarkOf({ dots: 'round', ink: 'card', mark: 'photo' }, { logo: 'l.png', avatar: 'a.jpg' })).toBe('a.jpg');
    expect(qrMarkOf({ dots: 'round', ink: 'card', mark: 'none' }, { logo: 'l.png', avatar: 'a.jpg' })).toBe('');
  });
});
