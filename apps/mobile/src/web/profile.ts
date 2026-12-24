// Copied from apps/web/lib/profile.ts by scripts/sync-web.mjs: change it there.
/**
 * The public profile as data. Both the published page and the Studio preview
 * build one of these and hand it to <PublicProfile>, so what the owner sees
 * while editing is what a visitor gets.
 */
import type { PublicCardAction, PublicPaymentLink } from './api';
import type { Lang } from './profileI18n';
import { brandInk, contrast, hexChannels, mix, textOn } from './color';
import { qrLookOf, type QrLook } from './qr-art';
import { lookOf, type CardFont, type CoverStyle, type Layout, type LinkStyle, type Look, type ThemeMode } from './look';

export type { ButtonStyle, CardFont, CoverStyle, Layout, LinkStyle, Look, MainAction, ThemeMode } from './look';

/** One part of a stored theme, read as the card reads it (see `lookOf`). */
export const coverOf = (v: unknown): CoverStyle => lookOf({ cover: v }).cover;
export const layoutOf = (v: unknown): Layout => lookOf({ layout: v }).layout;
export const modeOf = (v: unknown): ThemeMode => lookOf({ mode: v }).mode;
export const linkStyleOf = (v: unknown): LinkStyle => lookOf({ links: v }).links;
export const fontOf = (v: unknown): CardFont => lookOf({ font: v }).font;

/** The workspace behind a card, as the public card receives it. */
export interface CardBrand {
  name: string;
  logo: string | null;
  /** The logo as one colour on nothing, for a cover's pattern. */
  mark?: string | null;
}

/** What a card shows of its workspace. A person's own workspace is their name, not a company: it shows none. */
export function brandOf(org: { name: string; kind?: string; branding: Record<string, unknown> | null }): CardBrand | null {
  const b = org.branding;
  if (org.kind === 'PERSONAL') return null;
  const logo = typeof b?.logo === 'string' && b.logo ? b.logo : null;
  return { name: org.name, logo, mark: b?.markOf === b?.logo && typeof b?.logoMark === 'string' ? b.logoMark : null };
}

/**
 * The card's typefaces. Each covers Arabic and Latin: Elegant pairs Playfair
 * Display with Amiri for Arabic. "modern" is Readex Pro, one drawing for both
 * scripts.
 */
export const FONT_STACKS: Record<CardFont, string> = {
  modern: "'Readex Pro', 'IBM Plex Sans Arabic', sans-serif",
  cairo: "'Cairo', 'IBM Plex Sans Arabic', sans-serif",
  tajawal: "'Tajawal', 'IBM Plex Sans Arabic', sans-serif",
  almarai: "'Almarai', 'IBM Plex Sans Arabic', sans-serif",
  messiri: "'El Messiri', 'IBM Plex Sans Arabic', sans-serif",
  kufi: "'Reem Kufi', 'IBM Plex Sans Arabic', sans-serif",
  changa: "'Changa', 'IBM Plex Sans Arabic', sans-serif",
  elegant: "'Playfair Display', 'Amiri', Georgia, serif",
};

export interface ProfileSection {
  id: string;
  type: string;
  order?: number;
  isVisible?: boolean;
  content: Record<string, unknown>;
}

export interface ProfileData {
  slug: string;
  name: string;
  /** Job title. */
  title: string;
  company: string;
  about: string;
  /** A short line on the cover ("Welcome to my card"), when the owner wrote one. */
  greeting: string;
  avatar: string;
  /** Everything about how it looks; the parts named below are read from it. */
  look: Look;
  /** How its QR code is drawn. */
  qr: QrLook;
  coverImage: string;
  coverStyle: CoverStyle;
  layout: Layout;
  accent: string;
  mode: ThemeMode;
  /** The language shown. */
  lang: Lang;
  /** Every language the card is written in, its own first. */
  langs: Lang[];
  circle: boolean;
  verified: boolean;
  /** The workspace's name and logo, unless the owner turned it off. */
  brand: CardBrand | null;
  /** Which wallet passes the server can make for this card. */
  wallet: { apple: boolean; google: boolean };
  /** The workspace's privacy policy, linked under the exchange form. */
  privacyUrl: string | null;
  linkStyle: LinkStyle;
  font: CardFont;
  /** WhatsApp and LinkedIn links open their apps on a phone. */
  openInApp: boolean;
  /** Optional identity details, shown only when the owner filled them in. */
  meta: { available: string; location: string; languages: string; responseTime: string };
  /** The active profile variant's name, when one is being served. */
  profileName: string | null;
  /** What the owner does, which names the sections. */
  trade: Look['trade'];
  actions: PublicCardAction[];
  paymentLinks: PublicPaymentLink[];
  /** Everything but the bio, in order. */
  sections: ProfileSection[];
}

/** First non-empty string among `keys`. */
export function pick(content: Record<string, unknown> | null | undefined, ...keys: string[]): string {
  for (const k of keys) {
    const v = content?.[k];
    if (typeof v === 'string' && v.trim()) return v;
  }
  return '';
}

/**
 * Builds the profile from a card's stored shape. vcardData is the identity's
 * single editor; the BIO section is a fallback for older cards and the About.
 */
export function buildProfile(input: {
  slug: string;
  theme: Record<string, unknown> | null | undefined;
  vcardData: Record<string, unknown> | null | undefined;
  sections: ProfileSection[];
  actions: PublicCardAction[];
  paymentLinks: PublicPaymentLink[];
  verified?: boolean;
  brand?: CardBrand | null;
  wallet?: { apple: boolean; google: boolean };
  privacyUrl?: string | null;
  profileName?: string | null;
  /** Shown when the owner has not written a name yet (the Studio preview). */
  fallbackName?: string;
  /** The language to show, when the card has it; otherwise its own. */
  viewLang?: Lang | null;
}): ProfileData {
  const theme = input.theme ?? {};
  const base = input.vcardData ?? {};
  const bio = input.sections.find((s) => s.type === 'BIO');
  const look = lookOf(theme, base);
  // A logo of the card's own stands in for the company's, on a card no company is behind.
  // It goes by the company written on the card, or by none: the person's own name is there already.
  const brand = look.logo ? { name: input.brand?.name || pick(base, 'company'), logo: look.logo, mark: look.logoMark } : theme.brand === false ? null : (input.brand ?? null);
  const primary: Lang = theme.lang === 'ar' ? 'ar' : 'en';
  const alt = altOf(base, primary);
  // In the second language, each field it has replaces the card's own.
  const showAlt = !!alt && input.viewLang === alt.lang;
  const v: Record<string, unknown> = showAlt ? { ...base, ...alt.fields } : base;
  const available = v.available === true ? 'now' : typeof v.available === 'string' ? v.available : '';

  return {
    slug: input.slug,
    name: pick(v, 'fullName') || pick(bio?.content, 'title', 'headline') || input.fallbackName || 'Vertex Connect',
    // Older cards kept the job title under `org`.
    title: pick(v, 'title', 'org') || pick(bio?.content, 'subtitle'),
    company: pick(v, 'company'),
    greeting: pick(v, 'greeting'),
    about: (showAlt && alt!.fields.about) || pick(bio?.content, 'body', 'about'),
    avatar: pick(v, 'avatar'),
    coverImage: pick(v, 'coverImage') || pick(theme, 'coverImage'),
    look,
    qr: qrLookOf(theme),
    coverStyle: look.cover,
    layout: look.layout,
    accent: look.accent,
    mode: look.mode,
    lang: showAlt ? alt!.lang : primary,
    langs: alt ? [primary, alt.lang] : [primary],
    circle: look.photoShape ? look.photoShape === 'circle' : theme.avatarShape !== 'square',
    linkStyle: look.links,
    font: look.font,
    openInApp: theme.openInApp === true,
    verified: input.verified === true,
    brand,
    wallet: { apple: input.wallet?.apple === true, google: input.wallet?.google === true },
    privacyUrl: input.privacyUrl ?? null,
    meta: {
      available,
      location: pick(v, 'location'),
      languages: pick(v, 'languages'),
      responseTime: pick(v, 'responseTime'),
    },
    profileName: input.profileName ?? null,
    trade: look.trade,
    actions: [...input.actions].sort((a, b) => a.order - b.order),
    paymentLinks: [...input.paymentLinks].sort((a, b) => a.order - b.order),
    sections: input.sections
      .filter((s) => s.type !== 'BIO' && s.isVisible !== false)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
  };
}

/** The same card in another look: what a design's small picture shows. */
export function withLook(p: ProfileData, look: Look, coverImage: string): ProfileData {
  return {
    ...p,
    look,
    coverImage,
    accent: look.accent,
    mode: look.mode,
    coverStyle: look.cover,
    layout: look.layout,
    linkStyle: look.links,
    font: look.font,
    circle: look.photoShape ? look.photoShape === 'circle' : p.circle,
  };
}

/** A YouTube or Vimeo page link as its embeddable player URL, or null. */
export function embedUrl(raw: string): string | null {
  const yt = raw.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vimeo = raw.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return null;
}

/**
 * How a video plays on a card, whichever site it is on, and whether it stands
 * tall as phones film; null for a site whose player cannot be put here.
 */
export function embedOf(raw: string): { src: string; tall: boolean } | null {
  const src = embedUrl(raw);
  if (src) return { src, tall: /youtube\.com\/shorts\//.test(raw) };
  const tiktok = raw.match(/tiktok\.com\/(?:@[\w.-]+\/video|embed(?:\/v2)?)\/(\d{8,})/);
  if (tiktok) return { src: `https://www.tiktok.com/player/v1/${tiktok[1]}`, tall: true };
  const instagram = raw.match(/instagram\.com\/(?:[\w.]+\/)?(reel|reels|p|tv)\/([\w-]{5,})/);
  if (instagram) return { src: `https://www.instagram.com/${instagram[1] === 'reels' ? 'reel' : instagram[1]}/${instagram[2]}/embed`, tall: true };
  return null;
}

/** Adds a scheme to a bare domain so it opens as a link. */
export function externalUrl(raw: string): string {
  return /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
}

/**
 * The card's own light and dark palette, so it follows the card's theme
 * rather than whatever page it is rendered in (the Studio can be dark).
 */
const PALETTE = {
  light: {
    '--p-bg': '#e9ecf0',
    '--p-surface': '#ffffff',
    '--p-elevated': '#f3f4f6',
    '--p-panel': '#f3f4f6',
    '--p-fg': '#14171c',
    '--p-muted': '#4b525c',
    '--p-faint': '#626973',
    '--p-line': '#e6e8ec',
    '--p-line-strong': '#d5d9df',
  },
  dark: {
    '--p-bg': '#0c0c0e',
    '--p-surface': '#141416',
    '--p-elevated': '#24262b',
    '--p-panel': '#24262b',
    '--p-fg': '#ededee',
    '--p-muted': '#a1a1a8',
    '--p-faint': '#8b8b93',
    '--p-line': '#232327',
    '--p-line-strong': '#2f2f34',
  },
} as const;

/**
 * The palette on a background of the owner's choosing: its words near-black
 * or near-white, whichever reads better there, and its greys mixed from the
 * two, so any colour stays readable.
 */
export function paletteOn(bg: string): Record<string, string> {
  // Off-white where there is contrast to spare, pure white where every bit counts.
  const light = contrast(bg, '#f2f3f5') >= 7 ? '#f2f3f5' : '#ffffff';
  const fg = contrast(bg, '#14171c') >= contrast(bg, light) ? '#14171c' : light;
  // The softer greys keep 4.5:1; on a middling colour that leaves no room to soften.
  const soft = (most: number) => {
    let share = most;
    while (share > 0 && contrast(mix(fg, bg, share), mix(bg, fg, 0.07)) < 4.6) share -= 0.05;
    return mix(fg, bg, Math.max(0, share));
  };
  return {
    '--p-bg': mix(bg, fg === '#14171c' ? '#5b6470' : '#000000', 0.14),
    '--p-surface': bg,
    '--p-elevated': mix(bg, fg, 0.07),
    '--p-panel': mix(bg, fg, 0.07),
    '--p-fg': fg,
    '--p-muted': soft(0.3),
    '--p-faint': soft(0.4),
    '--p-line': mix(bg, fg, 0.1),
    '--p-line-strong': mix(bg, fg, 0.18),
  };
}

/**
 * The style variables for a profile; the page uses them for its backdrop too.
 * An "auto" card starts light, and globals.css switches it to the dark palette
 * when the visitor's phone is dark (see `profileAttrs`).
 */
export function profileStyle(p: Pick<ProfileData, 'accent' | 'mode'> & { font?: CardFont; look?: Pick<Look, 'bg' | 'accent2' | 'radius'> }): Record<string, string> {
  const family = p.font ? FONT_STACKS[p.font] : undefined;
  const vars: Record<string, string> = {
    ...(family ? { fontFamily: family } : {}),
    ...PALETTE[p.mode === 'dark' ? 'dark' : 'light'],
    ...(p.look?.bg ? paletteOn(p.look.bg) : {}),
    ...(p.look ? { '--p-r': String(p.look.radius), '--p-accent2': p.look.accent2 ?? p.accent, '--p-on-accent2': textOn(p.look.accent2 ?? p.accent) } : {}),
    '--p-accent': p.accent,
    '--p-accent-ch': hexChannels(p.accent),
    '--p-on-accent': textOn(p.accent),
  };
  return vars as Record<string, string>;
}

/** Marks an "auto" card so the stylesheet can follow the visitor's setting. */
export function profileAttrs(p: Pick<ProfileData, 'mode'> & { look?: Pick<Look, 'bg'> }): Record<string, string> {
  return p.mode === 'auto' && !p.look?.bg ? { 'data-p-auto': '' } : {};
}

/**
 * A brand colour made readable on the card. On an "auto" card it carries both
 * versions, and the stylesheet picks one (class `p-ink`).
 */
export function inkStyle(color: string, mode: ThemeMode): Record<string, string> {
  return {
    '--ink': brandInk(color, mode === 'dark' ? 'dark' : 'light'),
    '--ink-dark': brandInk(color, 'dark'),
  } as Record<string, string>;
}

/**
 * "Mariam Khaled" → "MK"; one word gives one letter. Arabic letters would join
 * into a word, so an Arabic name gives its first letter only.
 */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = (w: string | undefined) => (w ? Array.from(w)[0] ?? '' : '');
  if (/^[\u0600-\u06FF]/.test(words[0] ?? '')) return first(words[0]);
  const letters = words.length > 1 ? [first(words[0]), first(words[words.length - 1])] : [first(words[0])];
  return letters.join('').toUpperCase() || '•';
}

/** The identity fields a card can carry in its second language. */
export const ALT_FIELDS = ['fullName', 'title', 'company', 'location', 'languages', 'responseTime', 'about', 'greeting'] as const;

/**
 * The card's second language (`vcardData.alt`): the other language from its
 * own, with at least a name. An alt written for the language the card is now
 * in (the owner switched it) does not count.
 */
export function altOf(vcardData: Record<string, unknown> | null | undefined, primary: Lang): { lang: Lang; fields: Record<string, string> } | null {
  const raw = vcardData?.alt;
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as Record<string, unknown>;
  const lang: Lang = primary === 'ar' ? 'en' : 'ar';
  if (a.lang !== lang) return null;
  const fields: Record<string, string> = {};
  for (const k of ALT_FIELDS) {
    const v = a[k];
    if (typeof v === 'string' && v.trim()) fields[k] = v.trim();
  }
  return fields.fullName ? { lang, fields } : null;
}

/**
 * Which language a visitor sees: the one asked for in the address, else the
 * first their browser prefers among the card's, else the card's own.
 */
export function pickViewLang(langs: Lang[], asked: string | null | undefined, acceptLanguage: string | null | undefined): Lang {
  if (asked === 'ar' || asked === 'en') {
    if (langs.includes(asked)) return asked;
  }
  const prefs = (acceptLanguage ?? '')
    .split(',')
    .map((part) => {
      const [tag, q] = part.trim().split(';q=');
      return { lang: tag!.slice(0, 2).toLowerCase(), q: q ? Number(q) : 1 };
    })
    .filter((p) => p.lang && !Number.isNaN(p.q))
    .sort((a, b) => b.q - a.q);
  for (const p of prefs) if (langs.includes(p.lang as Lang)) return p.lang as Lang;
  return langs[0]!;
}
