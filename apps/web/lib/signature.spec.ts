import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { buildProfile } from './profile';
import { fitLogo, readSignatureOptions, SIGNATURE_DEFAULT, SIGNATURE_LAYOUTS, signatureData, signatureHas, signatureHtml, signatureText, type SignatureOptions } from './signature';
import { visitSource } from './visit-source';

const urls = ['https://instagram.com/mona', 'https://facebook.com/mona', 'https://www.linkedin.com/in/mona', 'https://x.com/mona', 'https://tiktok.com/@mona', 'https://youtube.com/@mona', 'https://t.me/mona'];
const card = (over: Record<string, unknown> = {}, theme: Record<string, unknown> = {}) =>
  buildProfile({
    slug: 'mona-adel',
    theme: { accent: '#0F766E', ...theme },
    vcardData: { fullName: 'Mona Adel', title: 'Sales Lead', company: 'Nile Homes', avatar: 'https://x.test/a.jpg', ...over },
    sections: [],
    actions: [
      { id: '1', type: 'CALL', order: 0, config: { phone: '01001112223' } },
      { id: '2', type: 'WHATSAPP', order: 1, config: { phone: '01001112223' } },
      { id: '3', type: 'EMAIL', order: 2, config: { email: 'mona@nile.test' } },
      { id: '4', type: 'WEBSITE', order: 3, config: { url: 'https://www.nile.test/' } },
      ...urls.map((url, i) => ({ id: `s${i}`, type: 'WEBSITE', order: 4 + i, config: { url } })),
    ],
    paymentLinks: [],
  });
const pictures = { photo: 'https://app.test/c/mona-adel/face?v=1&lang=en', logo: { src: 'https://app.test/logo.png', width: 600, height: 200 } };
const make = (p = card()) => signatureData(p, {}, 'https://app.test', pictures);
const all = (layout: SignatureOptions['layout']): SignatureOptions => ({ ...SIGNATURE_DEFAULT, layout });

describe('an email signature', () => {
  it('takes the card’s own details', () => {
    const d = make();
    expect(d).toMatchObject({ name: 'Mona Adel', company: 'Nile Homes', phone: '01001112223', email: 'mona@nile.test', website: { label: 'nile.test', href: 'https://www.nile.test/' }, accent: '#0F766E', cardUrl: 'https://app.test/c/mona-adel?via=signature' });
    expect(d.socials.map((s) => s.icon)).toEqual(['whatsapp', 'instagram', 'facebook', 'linkedin', 'twitter', 'tiktok']);
  });

  it('falls back to the contact’s phone and email when no button holds them', () => {
    const p = { ...card(), actions: [] };
    expect(signatureData(p, { phone: '0100', email: 'a@b.co' }, 'https://app.test', { photo: '', logo: null })).toMatchObject({ phone: '0100', email: 'a@b.co', website: null, socials: [] });
  });

  it.each(SIGNATURE_LAYOUTS)('is what mail programs can draw, within Gmail’s 10,000 characters (%s)', (layout) => {
    const html = signatureHtml(make(), all(layout));
    expect(html).toContain('Mona Adel');
    expect(html).toContain('mailto:mona@nile.test');
    expect(html).toContain('via=signature');
    expect(html).not.toMatch(/<svg|<style|class=|flex|var\(|undefined|\{/);
    for (const [, src] of html.matchAll(/src="([^"]+)"/g)) expect(src).toMatch(/^https:\/\//);
    expect(html.length).toBeLessThan(8000);
    expect((html.match(/<table/g) ?? []).length).toBe((html.match(/<\/table>/g) ?? []).length);
  });

  it('has a picture for each network it can show', () => {
    for (const { icon } of make().socials) expect(existsSync(new URL(`../public/signature/${icon}.png`, import.meta.url))).toBe(true);
  });

  it('leaves out what is switched off or missing', () => {
    const d = { ...make(), logo: null };
    const html = signatureHtml(d, { layout: 'side', show: { ...SIGNATURE_DEFAULT.show, phone: false, socials: false, button: false } });
    expect(html).not.toMatch(/tel:|\/signature\/|My digital card|logo\.png/);
    expect(signatureHas(d).logo).toBe(false);
  });

  it('reads right to left in Arabic, with numbers and addresses left to right', () => {
    const d = make(card({ fullName: 'منى عادل' }, { lang: 'ar' }));
    const html = signatureHtml(d, all('side'));
    expect(html).toMatch(/^<table dir="rtl"/);
    expect(html).toContain('border-right:3px solid #0F766E');
    expect(html).toContain('<span dir="ltr">0100 111 2223</span>');
    expect(html).toContain('بطاقتي الرقمية');
  });

  it('writes what people typed as words, never as code', () => {
    const p = card({ fullName: '<img src=x onerror=alert(1)>', title: '"R&D"' });
    p.actions = [{ id: '1', type: 'WEBSITE', order: 0, config: { url: 'javascript:alert(1)' } }];
    for (const layout of SIGNATURE_LAYOUTS) {
      const html = signatureHtml(make(p), all(layout));
      expect(html).not.toContain('<img src=x');
      expect(html).not.toContain('href="javascript');
      expect(html).toContain('&quot;R&amp;D&quot;');
    }
  });

  it('says the same in words', () => {
    expect(signatureText(make(), SIGNATURE_DEFAULT)).toBe('Mona Adel\nSales Lead, Nile Homes\n01001112223\nmona@nile.test\nnile.test\nMy digital card: https://app.test/c/mona-adel?via=signature');
  });

  it('fits a logo without stretching it, and never enlarges it', () => {
    expect(fitLogo(600, 200, { width: 92, height: 44 })).toEqual({ width: 92, height: 31 });
    expect(fitLogo(100, 400, { width: 92, height: 44 })).toEqual({ width: 11, height: 44 });
    expect(fitLogo(30, 20, { width: 92, height: 44 })).toEqual({ width: 30, height: 20 });
  });

  it('keeps the last choices, whatever was stored', () => {
    expect(readSignatureOptions(null)).toEqual(SIGNATURE_DEFAULT);
    expect(readSignatureOptions('null')).toEqual(SIGNATURE_DEFAULT);
    expect(readSignatureOptions('{"layout":"line","show":{"phone":false,"x":1}}')).toEqual({ layout: 'line', show: { ...SIGNATURE_DEFAULT.show, phone: false } });
  });
});

describe('where a visit came from', () => {
  const at = { search: '', hostname: 'app.test' };
  it('goes by the address, then by the site that linked to it', () => {
    expect(visitSource({ ...at, search: '?via=signature&lang=ar' }, 'https://mail.google.com/')).toEqual({ via: 'signature' });
    expect(visitSource({ ...at, search: '?via=else' }, '')).toBeUndefined();
    expect(visitSource(at, 'https://www.linkedin.com/feed?x=1')).toEqual({ from: 'linkedin.com' });
    expect(visitSource(at, 'https://app.test/dashboard')).toBeUndefined();
    expect(visitSource(at, 'android-app://com.whatsapp/')).toBeUndefined();
  });
});
