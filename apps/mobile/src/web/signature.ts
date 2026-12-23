// Copied from apps/web/lib/signature.ts by scripts/sync-web.mjs: change it there.
/**
 * A card as an email signature. Mail programs are not browsers: Outlook lays
 * out with Word, Gmail drops style sheets, and none draw SVG or web fonts. So
 * it is tables, styles on each element, and pictures at full addresses.
 */
import { actionHref } from './actions';
import { resolveAction } from './brandIcons';
import { textOn } from './color';
import { spacedPhone } from './phone-display';
import type { ProfileData } from './profile';

export const SIGNATURE_LAYOUTS = ['side', 'card', 'line'] as const;
export type SignatureLayout = (typeof SIGNATURE_LAYOUTS)[number];

/** What can be left out. */
export const SIGNATURE_PARTS = ['photo', 'logo', 'phone', 'email', 'website', 'socials', 'button'] as const;
export type SignaturePart = (typeof SIGNATURE_PARTS)[number];

export interface SignatureOptions {
  layout: SignatureLayout;
  show: Record<SignaturePart, boolean>;
}

export const SIGNATURE_DEFAULT: SignatureOptions = {
  layout: 'side',
  show: { photo: true, logo: true, phone: true, email: true, website: true, socials: true, button: true },
};

/** Networks with a picture in public/signature, WhatsApp among them. */
const ICONS = new Set(['whatsapp', 'instagram', 'facebook', 'linkedin', 'telegram', 'twitter', 'threads', 'github', 'behance', 'youtube', 'map-pin', 'pinterest', 'tiktok', 'snapchat']);
/** More than this is a toolbar, not a signature. */
const MAX_ICONS = 6;

export interface SignaturePicture {
  src: string;
  width: number;
  height: number;
}

export interface SignatureData {
  lang: 'ar' | 'en';
  name: string;
  title: string;
  company: string;
  phone: string;
  email: string;
  website: { label: string; href: string } | null;
  socials: { icon: string; label: string; href: string }[];
  photo: string;
  logo: SignaturePicture | null;
  accent: string;
  /** The card, marked so its visits are counted as the signature's. */
  cardUrl: string;
  /** This site, for the networks' pictures. */
  origin: string;
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** What a card gives its signature. `photo` and `logo` are the pictures as mail can show them. */
export function signatureData(p: ProfileData, contact: { phone?: unknown; email?: unknown }, origin: string, pictures: { photo: string; logo: SignaturePicture | null }): SignatureData {
  const of = (type: string) => p.actions.find((a) => a.type === type && actionHref(a, p.slug));
  const found = p.actions.flatMap((a) => {
    const r = resolveAction(a, p.slug);
    return r ? [{ a, r }] : [];
  });
  const site = found.find(({ a, r }) => a.type === 'WEBSITE' && r.brand.icon === 'globe');
  const seen = new Set<string>();
  const socials = found
    .filter(({ r }) => ICONS.has(r.brand.icon) && !seen.has(r.brand.icon) && seen.add(r.brand.icon))
    .slice(0, MAX_ICONS)
    .map(({ r }) => ({ icon: r.brand.icon, label: r.brand.label, href: r.href }));
  return {
    lang: p.lang,
    name: p.name,
    title: p.title,
    company: p.company || p.brand?.name || '',
    phone: str(of('CALL')?.config.phone) || str(contact.phone),
    email: str(of('EMAIL')?.config.email) || str(contact.email),
    website: site ? { label: site.r.subtitle, href: site.r.href } : null,
    socials,
    photo: pictures.photo,
    logo: pictures.logo,
    accent: /^#[a-f\d]{6}$/i.test(p.accent) ? p.accent : '#1557E6',
    cardUrl: `${origin}/c/${encodeURIComponent(p.slug)}?via=signature${p.lang !== p.langs[0] ? `&lang=${p.lang}` : ''}`,
    origin,
  };
}

/** Which parts this card has something to put in. */
export function signatureHas(d: SignatureData): Record<SignaturePart, boolean> {
  return { photo: !!d.photo, logo: !!d.logo, phone: !!d.phone, email: !!d.email, website: !!d.website, socials: d.socials.length > 0, button: true };
}

/** A logo's size in the signature: as large as its shape allows within the box, never stretched. */
export function fitLogo(width: number, height: number, box: { width: number; height: number }): { width: number; height: number } {
  const z = Math.min(box.width / width, box.height / height, 1);
  return { width: Math.max(1, Math.round(width * z)), height: Math.max(1, Math.round(height * z)) };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/** Only addresses mail opens; anything else (a script) becomes the card's own link. */
const safe = (href: string, d: SignatureData) => esc(/^(https?|tel|mailto):/i.test(href) ? href : d.cardUrl);

const INK = '#14171c';
const MUTED = '#5b626c';
const LINE = '#dfe2e7';
const FONT = "font-family:'Segoe UI',Arial,Helvetica,sans-serif;";

export const CARD_LABEL = { en: 'My digital card', ar: 'بطاقتي الرقمية' } as const;

/** The message it is shown under, in its own language whatever the app's. */
export const SAMPLE = {
  en: ['Hello Sara,', 'Thank you for your time today. My details are below whenever you need them.'],
  ar: ['أهلًا سارة،', 'شكرًا على وقتك اليوم. تجدين بياناتي في الأسفل متى احتجتِ إليها.'],
} as const;

const text = (size: number, color: string, extra = '') => `${FONT}font-size:${size}px;line-height:1.5;color:${color};${extra}`;
const table = (d: SignatureData, inner: string) => `<table dir="${d.lang === 'ar' ? 'rtl' : 'ltr'}" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">${inner}</table>`;
const row = (d: SignatureData, cell: string, top = 0) => `<tr><td align="${d.lang === 'ar' ? 'right' : 'left'}" style="padding:${top}px 0 0 0;">${cell}</td></tr>`;
const link = (href: string, label: string, style: string, { ltr = false, underline = false } = {}) =>
  `<a href="${href}" target="_blank" style="${style}text-decoration:${underline ? 'underline' : 'none'};">${ltr ? `<span dir="ltr">${esc(label)}</span>` : esc(label)}</a>`;
const img = (src: string, w: number, h: number, alt: string, extra = '') => `<img src="${esc(src)}" width="${w}" height="${h}" alt="${esc(alt)}" border="0" style="display:block;width:${w}px;height:${h}px;${extra}">`;

/** A picture that opens the card. */
const toCard = (d: SignatureData, inner: string) => `<a href="${esc(d.cardUrl)}" target="_blank" style="text-decoration:none;">${inner}</a>`;

/** The phone, email and website that are wanted, each a link. */
function contacts(d: SignatureData, on: (p: SignaturePart) => boolean, size: number): string[] {
  const s = text(size, INK, 'white-space:nowrap;');
  return [
    on('phone') ? link(`tel:${esc(d.phone.replace(/[^\d+]/g, ''))}`, spacedPhone(d.phone), s, { ltr: true }) : '',
    on('email') ? link(safe(`mailto:${d.email}`, d), d.email, s, { ltr: true }) : '',
    on('website') && d.website ? link(safe(d.website.href, d), d.website.label, s, { ltr: true }) : '',
  ].filter(Boolean);
}

function socials(d: SignatureData): string {
  const gap = d.lang === 'ar' ? 'padding:0 0 0 7px;' : 'padding:0 7px 0 0;';
  return table(d, `<tr>${d.socials.map((s) => `<td style="${gap}"><a href="${safe(s.href, d)}" target="_blank">${img(`${d.origin}/signature/${s.icon}.png`, 24, 24, s.label)}</a></td>`).join('')}</tr>`);
}

function button(d: SignatureData): string {
  return table(d, `<tr><td bgcolor="${d.accent}" style="background:${d.accent};border-radius:9px;padding:7px 15px;">${link(esc(d.cardUrl), CARD_LABEL[d.lang], text(13, textOn(d.accent), 'font-weight:bold;white-space:nowrap;'))}</td></tr>`);
}

/** The signature as mail takes it. */
export function signatureHtml(d: SignatureData, o: SignatureOptions): string {
  const has = signatureHas(d);
  const on = (p: SignaturePart) => o.show[p] && has[p];
  const rtl = d.lang === 'ar';
  const start = rtl ? 'right' : 'left';
  const sep = `<span style="${text(13, '#9aa0a9')}">&nbsp;&nbsp;|&nbsp; </span>`;
  const comma = rtl ? '، ' : ', ';
  const role = [d.title, d.company].filter(Boolean).join(comma);
  const face = (size: number) => toCard(d, img(d.photo, size, size, d.name));
  const logo = (box: { width: number; height: number }) => {
    const z = fitLogo(d.logo!.width, d.logo!.height, box);
    return toCard(d, img(d.logo!.src, z.width, z.height, d.company || d.name));
  };
  let html: string;

  if (o.layout === 'line') {
    const lines = contacts(d, on, 13);
    if (on('button')) lines.push(link(esc(d.cardUrl), CARD_LABEL[d.lang], text(13, INK, 'font-weight:bold;white-space:nowrap;'), { underline: true }));
    html = table(
      d,
      row(d, `<span style="${text(14, INK, 'font-weight:bold;')}">${esc(d.name)}</span>${role ? `<span style="${text(14, MUTED)}">${rtl ? '، ' : ', '}${esc(role)}</span>` : ''}`) + (lines.length ? row(d, lines.join(sep), 2) : ''),
    );
  } else if (o.layout === 'card') {
    const pad = rtl ? 'padding:0 0 0 14px;' : 'padding:0 14px 0 0;';
    const lines = contacts(d, on, 13);
    const end = [on('button') ? `<td style="${pad}">${button(d)}</td>` : '', on('socials') ? `<td>${socials(d)}</td>` : ''].join('');
    html = table(
      d,
      (on('logo') ? row(d, logo({ width: 150, height: 40 })) : '') +
        row(
          d,
          table(
            d,
            `<tr>${on('photo') ? `<td style="${pad}">${face(60)}</td>` : ''}<td align="${start}"><div style="${text(18, INK, 'font-weight:bold;')}">${esc(d.name)}</div>${role ? `<div style="${text(13, MUTED)}">${esc(role)}</div>` : ''}</td></tr>`,
          ),
          on('logo') ? 14 : 0,
        ) +
        (lines.length ? `<tr><td align="${start}" style="padding:12px 0 0 0;"><div style="border-top:1px solid ${LINE};padding:10px 0 0 0;">${lines.join(sep)}</div></td></tr>` : '') +
        (end ? row(d, table(d, `<tr>${end}</tr>`), 12) : ''),
    );
  } else {
    const side = [on('photo') ? row(d, face(92)) : '', on('logo') ? row(d, logo({ width: 92, height: 44 }), on('photo') ? 12 : 0) : ''].join('');
    const [a, b] = rtl ? ['left', 'right'] : ['right', 'left'];
    const details = table(
      d,
      row(d, `<div style="${text(18, INK, 'font-weight:bold;line-height:1.35;')}">${esc(d.name)}</div>${d.title ? `<div style="${text(13, MUTED)}">${esc(d.title)}</div>` : ''}${d.company ? `<div style="${text(13, MUTED)}">${esc(d.company)}</div>` : ''}`) +
        contacts(d, on, 13).map((c, i) => row(d, c, i ? 0 : 8)).join('') +
        (on('socials') ? row(d, socials(d), 11) : '') +
        (on('button') ? row(d, button(d), 12) : ''),
    );
    html = table(
      d,
      `<tr>${side ? `<td valign="top" style="padding-${a}:16px;">${table(d, side)}</td>` : ''}<td valign="top" style="border-${b}:3px solid ${d.accent};padding-${b}:16px;">${details}</td></tr>`,
    );
  }
  return html;
}

/** The same in words, for a mail that takes no more. */
export function signatureText(d: SignatureData, o: SignatureOptions): string {
  const has = signatureHas(d);
  const on = (p: SignaturePart) => o.show[p] && has[p];
  return [
    d.name,
    [d.title, d.company].filter(Boolean).join(d.lang === 'ar' ? '، ' : ', '),
    on('phone') ? d.phone : '',
    on('email') ? d.email : '',
    on('website') && d.website ? d.website.label : '',
    on('button') ? `${CARD_LABEL[d.lang]}: ${d.cardUrl}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** Choices kept from last time, read back whole whatever is stored. */
export function readSignatureOptions(raw: string | null): SignatureOptions {
  try {
    const v = JSON.parse(raw ?? '') as Partial<SignatureOptions> | null;
    const layout = SIGNATURE_LAYOUTS.find((l) => l === v?.layout) ?? SIGNATURE_DEFAULT.layout;
    const show = { ...SIGNATURE_DEFAULT.show };
    for (const p of SIGNATURE_PARTS) if (typeof v?.show?.[p] === 'boolean') show[p] = v.show[p];
    return { layout, show };
  } catch {
    return SIGNATURE_DEFAULT;
  }
}
