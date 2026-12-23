import { describe, expect, it } from 'vitest';
import { contrast } from './color';
import { solidify, unblended } from './logo';
import { brandDesigns, DESIGNS, dress, lookOf, surprise, wears } from './look';
import { buildProfile, paletteOn, profileStyle } from './profile';

const HOST = 'https://app.test';

describe('the stored look', () => {
  it('draws a card from before as it was', () => {
    const look = lookOf({ accent: '#1f3d36', mode: 'dark', cover: 'gradient', links: 'list', layout: 'classic' });
    expect(look).toMatchObject({ accent: '#1f3d36', mode: 'dark', cover: 'solid', links: 'icons', layout: 'classic', panel: 'glass', radius: 1, coverH: null, nameSize: null, cta: 'save', bg: null });
  });

  it('refuses what it does not know and keeps sizes within reach', () => {
    const look = lookOf({ accent: 'red', bg: 'url(x)', coverH: 9000, coverDim: -4, nameSize: '40', radius: 9, logo: 'javascript:alert(1)', cta: 'steal' });
    expect(look).toMatchObject({ accent: '#2563eb', bg: null, coverH: 560, coverDim: 0, nameSize: null, radius: 1.2, logo: null, cta: 'save' });
  });

  it('knows what the owner chose on a card made before that was kept', () => {
    expect(lookOf({ accent: '#1f3d36', font: 'cairo' }, { coverImage: `${HOST}/uploads/a.jpg` }).own).toEqual(['colors', 'font', 'photo']);
    expect(lookOf({ accent: '#2563eb' }, { coverImage: `${HOST}/covers/home.jpg` }).own).toEqual([]);
    expect(lookOf({ accent: '#1f3d36', own: [] }).own).toEqual([]);
  });
});

describe('ready designs', () => {
  const mine = { ...lookOf({ accent: '#7A1FA2', accent2: '#FCD003', font: 'messiri', nameSize: 44, own: ['colors', 'font', 'photo'] }), logo: `${HOST}/uploads/l.png`, cta: 'whatsapp' as const };
  const photo = `${HOST}/uploads/me.jpg`;
  const tower = DESIGNS.find((d) => d.key === 'tower')!;
  const stripes = DESIGNS.find((d) => d.key === 'stripes')!;

  it('keep the owner’s colours, font and photo, and what is not a design’s to change', () => {
    const { look, coverImage } = dress(mine, photo, tower, true, HOST);
    expect(look).toMatchObject({ accent: '#7A1FA2', accent2: '#FCD003', bg: null, font: 'messiri', layout: 'spotlight', nameSize: null, logo: mine.logo, cta: 'whatsapp', own: ['colors', 'font', 'photo'] });
    expect(coverImage).toBe(photo);
    // A design in a plain colour stays plain.
    expect(dress(mine, photo, stripes, true, HOST).coverImage).toBe('');
  });

  it('are put on whole when asked', () => {
    const { look, coverImage } = dress(mine, photo, tower, false, HOST);
    expect(look).toMatchObject({ accent: '#1557E6', accent2: null, bg: '#14171C', mode: 'dark', font: 'cairo', own: [] });
    expect(coverImage).toBe(`${HOST}/covers/towers.jpg`);
  });

  it('each know when they are the one worn, and no other', () => {
    for (const d of DESIGNS) {
      const to = dress(lookOf(null), '', d, true, HOST);
      expect(DESIGNS.filter((x) => wears(to.look, to.coverImage, x, true)).map((x) => x.key)).toEqual([d.key]);
      // What is stored and read again is the same look.
      expect(lookOf(JSON.parse(JSON.stringify(to.look)), { coverImage: to.coverImage })).toEqual(to.look);
    }
  });

  it('in a company’s colours are all in them', () => {
    for (const d of brandDesigns(['#7A1FA2', '#FCD003'], null, true)) expect(d.look.accent).toBe('#7A1FA2');
    expect(brandDesigns(['#7A1FA2'], null, false).some((d) => d.look.cover === 'logo')).toBe(false);
    expect(brandDesigns([], null, false)).toHaveLength(8);
  });

  it('a surprise never touches what was chosen by hand', () => {
    for (let i = 0; i < 60; i++) expect(surprise(mine, photo, true).look).toMatchObject({ accent: '#7A1FA2', bg: null, font: 'messiri' });
  });
});

describe('any background stays readable', () => {
  it('its words reach 4.5:1, soft ones too, unless the colour itself allows no more', () => {
    for (const bg of ['#FFFFFF', '#FAF6EF', '#14171C', '#0C1B33', '#201018', '#FFC22E', '#F2A0C4', '#7A1FA2', '#0E7C86']) {
      const p = paletteOn(bg);
      expect(contrast(p['--p-fg']!, bg), bg).toBeGreaterThanOrEqual(4.5);
      const best = contrast(p['--p-fg']!, p['--p-panel']!);
      for (const k of ['--p-muted', '--p-faint']) expect(contrast(p[k]!, p['--p-panel']!), `${bg} ${k}`).toBeGreaterThanOrEqual(Math.min(4.5, best) - 0.05);
    }
  });

  it('and is the card’s own, not the visitor’s phone’s', () => {
    const p = buildProfile({ slug: 's', theme: { bg: '#201018', mode: 'auto' }, vcardData: {}, sections: [], actions: [], paymentLinks: [] });
    expect(p.mode).toBe('dark');
    expect((profileStyle(p) as Record<string, string>)['--p-surface']).toBe('#201018');
  });
});

describe('a logo', () => {
  it('of the card’s own stands where a company’s would', () => {
    const base = { slug: 's', vcardData: { fullName: 'Lamma' }, sections: [], actions: [], paymentLinks: [] };
    expect(buildProfile({ ...base, theme: { logo: '/uploads/a.png' }, brand: null }).brand).toEqual({ name: '', logo: '/uploads/a.png', mark: null });
    expect(buildProfile({ ...base, theme: {}, brand: null }).brand).toBeNull();
  });

  it('gives its own colours, not the blur between them', () => {
    expect(unblended(['#7a1fa2', '#fcd003', '#dcc5e6', '#b97758'])).toEqual(['#7a1fa2', '#fcd003']);
    expect(unblended(['#0b5fa5', '#f28c28', '#0f6b4f'])).toEqual(['#0b5fa5', '#f28c28', '#0f6b4f']);
  });

  it('on a white square loses the square and keeps its drawing', () => {
    // White, dark purple, yellow: nothing, solid, faint.
    const px = new Uint8ClampedArray([255, 255, 255, 255, 60, 10, 90, 255, 252, 208, 3, 255]);
    solidify(px);
    expect(px[3]).toBe(0);
    expect(px[7]).toBe(255);
    expect(px[11]).toBeGreaterThan(20);
    expect(px[11]).toBeLessThan(120);
  });
});
