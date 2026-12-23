// Copied from apps/web/lib/look.ts by scripts/sync-web.mjs: change it there.
import { readyCoverOf, readyCoverUrl, type ReadyCover } from './covers';
import { luminance } from './color';
import { isTrade, type Trade } from './work';

/**
 * How a card looks, beyond its words: everything the "Look" page of the
 * editor changes. It is stored in the card's theme, each part under its own
 * key, and read back here: whatever is missing or not understood takes the
 * value that draws the card as it was before that part existed.
 */

export const COVER_STYLES = ['solid', 'lines', 'dots', 'waves', 'grid', 'mesh', 'constellation', 'logo'] as const;
export type CoverStyle = (typeof COVER_STYLES)[number];
export const LAYOUTS = ['classic', 'centered', 'spotlight', 'banner', 'split', 'minimal'] as const;
export type Layout = (typeof LAYOUTS)[number];
export const LINK_STYLES = ['icons', 'rows', 'large', 'columns', 'buttons'] as const;
export type LinkStyle = (typeof LINK_STYLES)[number];
export const CARD_FONTS = ['modern', 'cairo', 'tajawal', 'almarai', 'messiri', 'elegant', 'kufi', 'changa'] as const;
export type CardFont = (typeof CARD_FONTS)[number];
/** What the name stands on, over a photo. */
export const PANELS = ['glass', 'light', 'brand', 'none'] as const;
export type Panel = (typeof PANELS)[number];
export const PHOTO_SHAPES = ['rounded', 'circle', 'square'] as const;
export type PhotoShape = (typeof PHOTO_SHAPES)[number];
export const BUTTON_STYLES = ['filled', 'outline', 'pill', 'stacked'] as const;
export type ButtonStyle = (typeof BUTTON_STYLES)[number];
/** What the card's first button does. */
export const MAIN_ACTIONS = ['save', 'whatsapp', 'call', 'menu', 'booking', 'projects'] as const;
export type MainAction = (typeof MAIN_ACTIONS)[number];
/** How the photos of a gallery, and the entries of a menu, are laid out. */
export const GALLERY_STYLES = ['grid', 'strip', 'hero'] as const;
export type GalleryStyle = (typeof GALLERY_STYLES)[number];
export const MENU_STYLES = ['photos', 'cards', 'text'] as const;
export type MenuStyle = (typeof MENU_STYLES)[number];
export type ThemeMode = 'light' | 'dark' | 'auto';

export interface Look {
  accent: string;
  /** The name's panel, where the layout has one; the first colour when absent. */
  accent2: string | null;
  /** The card's own background; absent, it is white, dark or the visitor's (`mode`). */
  bg: string | null;
  mode: ThemeMode;
  cover: CoverStyle;
  /** The cover's height; absent, the layout's own. */
  coverH: number | null;
  /** How much its photo is darkened, in percent. */
  coverDim: number;
  /** Which part of a tall photo shows, from its top (0) to its foot (100). */
  coverPos: number;
  layout: Layout;
  panel: Panel;
  nameSize: number | null;
  photoShape: PhotoShape | null;
  /** The company's logo on a corner of the cover. */
  logoTag: boolean;
  /** A logo of this card's own, for whoever has no company workspace. */
  logo: string | null;
  logoMark: string | null;
  font: CardFont;
  links: LinkStyle;
  /** The way the apps show was picked, not only left as it came. */
  linksPicked: boolean;
  /** The apps' logos in the card's colour rather than their own. */
  mono: boolean;
  buttons: ButtonStyle;
  /** The corners: 0 sharp, 1 the card's own, a little over 1 rounder. */
  radius: number;
  /** The first button; absent, the one that suits the trade. */
  cta: MainAction | null;
  /** What the owner does, which names their sections and picks the first button. */
  trade: Trade | null;
  gallery: GalleryStyle;
  menu: MenuStyle;
  /** The sections each in a box, or straight on the card. */
  frame: 'plain' | 'boxed';
  /** What the owner chose by hand, which a ready design leaves alone. */
  own: OwnPart[];
}
export const OWN_PARTS = ['colors', 'font', 'photo'] as const;
export type OwnPart = (typeof OWN_PARTS)[number];

export const HEX = /^#[0-9a-f]{6}$/i;
const oneOf = <T extends string>(list: readonly T[], v: unknown, or: T): T => (list.includes(v as T) ? (v as T) : or);
const hex = (v: unknown) => (typeof v === 'string' && HEX.test(v) ? v : null);
const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
const picture = (v: unknown) => (typeof v === 'string' && /^(https?:\/\/|\/uploads\/)/.test(v) ? v : null);

export const DEFAULT_ACCENT = '#2563eb';
export const COVER_H = { min: 150, max: 560 };
export const NAME_SIZE = { min: 20, max: 46 };

/** The dark a card's background has to be for its words to turn light. */
export const isDark = (color: string) => luminance(color) < 0.2;

export function lookOf(theme: Record<string, unknown> | null | undefined, vcard?: Record<string, unknown> | null): Look {
  const t = theme ?? {};
  const bg = hex(t.bg);
  const accent = hex(t.accent) ?? DEFAULT_ACCENT;
  const font = oneOf(CARD_FONTS, t.font, 'modern');
  const photo = typeof vcard?.coverImage === 'string' ? vcard.coverImage : '';
  return {
    accent,
    accent2: hex(t.accent2),
    bg,
    // A background of its own says by itself whether the words on it are light.
    mode: bg ? (isDark(bg) ? 'dark' : 'light') : oneOf(['light', 'dark', 'auto'] as const, t.mode, 'light'),
    cover: oneOf(COVER_STYLES, t.cover, 'solid'),
    coverH: num(t.coverH, COVER_H.min, COVER_H.max),
    coverDim: num(t.coverDim, 0, 70) ?? 0,
    coverPos: num(t.coverPos, 0, 100) ?? 50,
    layout: oneOf(LAYOUTS, t.layout, 'classic'),
    panel: oneOf(PANELS, t.panel, 'glass'),
    nameSize: num(t.nameSize, NAME_SIZE.min, NAME_SIZE.max),
    photoShape: t.photoShape == null ? null : oneOf(PHOTO_SHAPES, t.photoShape, 'rounded'),
    logoTag: t.logoTag === true,
    logo: picture(t.logo),
    logoMark: picture(t.logoMark),
    font,
    // "list" was stored on every card as the old default, chosen or not, so it reads as today's.
    links: oneOf(LINK_STYLES, t.links, 'icons'),
    linksPicked: t.linksPicked === true,
    mono: t.mono === true,
    buttons: oneOf(BUTTON_STYLES, t.buttons, 'filled'),
    radius: num(t.radius, 0, 1.2) ?? 1,
    cta: t.cta == null ? null : oneOf(MAIN_ACTIONS, t.cta, 'save'),
    trade: isTrade(t.trade) ? t.trade : null,
    gallery: oneOf(GALLERY_STYLES, t.gallery, 'grid'),
    menu: oneOf(MENU_STYLES, t.menu, 'photos'),
    frame: t.frame === 'boxed' ? 'boxed' : 'plain',
    // Cards made before this was kept: what differs from how a card starts was chosen.
    own: Array.isArray(t.own)
      ? OWN_PARTS.filter((k) => (t.own as unknown[]).includes(k))
      : [...(accent.toLowerCase() !== DEFAULT_ACCENT ? (['colors'] as const) : []), ...(font !== 'modern' ? (['font'] as const) : []), ...(photo && !readyCoverOf(photo) ? (['photo'] as const) : [])],
  };
}

/* ------------------------------------------------------------------------- */

export const DESIGN_FIELDS = ['company', 'property', 'personal', 'food', 'health', 'sport', 'beauty'] as const;
export type DesignField = (typeof DESIGN_FIELDS)[number];
/** What a design sets; the rest of the look goes back to how a card starts. */
export type DesignLook = Partial<Omit<Look, NotDesign>>;
/** What is the owner's to say, never a design's. */
type NotDesign = 'own' | 'logo' | 'logoMark' | 'cta' | 'trade' | 'gallery' | 'menu' | 'frame';
export interface Design {
  key: string;
  field: DesignField;
  /** Its cover, one of the ready photos; none for a cover in the card's colour. */
  photo: ReadyCover | null;
  look: DesignLook;
}
const design = (key: string, field: DesignField, photo: ReadyCover | null, look: DesignLook): Design => ({ key, field, photo, look });

export const DESIGNS: Design[] = [
  design('villa', 'property', 'home', { accent: '#1F3D36' }),
  design('tower', 'property', 'towers', { accent: '#1557E6', bg: '#14171C', layout: 'spotlight', font: 'cairo', radius: 0.5, coverH: 520 }),
  design('office', 'company', 'office', { accent: '#2B2E33', layout: 'banner', font: 'tajawal', radius: 0.5, coverH: 300 }),
  design('formal', 'company', 'law', { accent: '#5A1F2E', font: 'elegant', links: 'rows', radius: 0.1, panel: 'light', nameSize: 34 }),
  design('stripes', 'company', null, { accent: '#14284B', cover: 'lines', font: 'almarai', nameSize: 38 }),
  design('clean', 'company', null, { accent: '#14284B', layout: 'minimal', font: 'tajawal', links: 'rows', radius: 0.5 }),
  design('halves', 'company', 'desk', { accent: '#0E7C86', layout: 'split', font: 'almarai', coverH: 230, links: 'columns', radius: 0.6 }),
  design('simple', 'personal', null, { accent: '#1557E6', layout: 'centered', coverH: 190 }),
  design('night', 'personal', null, { accent: '#6D4AFF', layout: 'centered', cover: 'waves', coverH: 210, bg: '#14171C', font: 'cairo', links: 'large', buttons: 'pill' }),
  design('bold', 'personal', null, { accent: '#FFC22E', cover: 'dots', nameSize: 44, font: 'changa', bg: '#14171C', links: 'large' }),
  design('rose', 'personal', null, { accent: '#F2A0C4', layout: 'centered', coverH: 180, font: 'messiri', bg: '#FAF6EF', buttons: 'pill' }),
  design('warm', 'personal', 'desk', { accent: '#A33A17', bg: '#FAF6EF', layout: 'banner', coverH: 320, font: 'messiri' }),
  design('table', 'food', 'dining', { accent: '#A33A17', layout: 'spotlight', coverH: 520, font: 'cairo' }),
  design('cafe', 'food', 'dining', { accent: '#5A1F2E', bg: '#201018', panel: 'brand', font: 'kufi', radius: 0.5 }),
  design('clinic', 'health', 'clinic', { accent: '#0E7C86', layout: 'centered', coverH: 220, font: 'tajawal', links: 'rows' }),
  design('centre', 'health', 'clinic', { accent: '#1557E6', layout: 'banner', coverH: 300, links: 'columns', font: 'almarai', bg: '#F1F4F9' }),
  design('gym', 'sport', 'gym', { accent: '#FFC22E', layout: 'spotlight', coverH: 520, bg: '#14171C', font: 'changa', radius: 0.1, nameSize: 40 }),
  design('salon', 'beauty', 'salon', { accent: '#2B2E33', layout: 'centered', coverH: 230, font: 'messiri', links: 'large', buttons: 'pill' }),
];

/** How a card starts, for the parts a design says nothing about. */
const START: Omit<Look, NotDesign> = {
  accent: DEFAULT_ACCENT,
  accent2: null,
  bg: null,
  mode: 'light',
  cover: 'solid',
  coverH: null,
  coverDim: 0,
  coverPos: 50,
  layout: 'classic',
  panel: 'glass',
  nameSize: null,
  photoShape: null,
  logoTag: false,
  font: 'modern',
  links: 'icons',
  linksPicked: true,
  mono: false,
  buttons: 'filled',
  radius: 1,
};

export interface Dressed {
  look: Look;
  coverImage: string;
}

/**
 * A card put in a design. What its owner chose by hand (their colours, their
 * font, their own photo) stays when `keep` is on, so trying designs never
 * undoes that work.
 */
export function dress(look: Look, coverImage: string, d: Pick<Design, 'photo' | 'look'>, keep: boolean, origin?: string): Dressed {
  const own = keep ? look.own : [];
  const next: Look = { ...look, ...START, ...d.look, own };
  if (own.includes('colors')) Object.assign(next, { accent: look.accent, accent2: look.accent2, bg: look.bg, mode: look.mode });
  else if (next.bg) next.mode = isDark(next.bg) ? 'dark' : 'light';
  if (own.includes('font')) next.font = look.font;
  let photo = d.photo ? readyCoverUrl(d.photo, origin) : '';
  // Their own photo takes the place of a design's; a design in a plain colour stays plain.
  if (photo && own.includes('photo') && coverImage && !readyCoverOf(coverImage)) photo = coverImage;
  return { look: next, coverImage: photo };
}

/** Whether a card already wears a design (as `dress` would put it on). */
export function wears(look: Look, coverImage: string, d: Design, keep: boolean): boolean {
  const to = dress(look, coverImage, d, keep);
  const same = (Object.keys(START) as (keyof typeof START)[]).every((k) => k === 'linksPicked' || JSON.stringify(to.look[k]) === JSON.stringify(look[k]));
  const name = (url: string) => readyCoverOf(url) ?? url;
  return same && name(to.coverImage) === name(coverImage);
}

/** Eight ways to wear a company's colours, made from its logo's. */
export const BRAND_KEYS = ['calm', 'raised', 'centred', 'plain', 'photo', 'halves', 'pattern', 'dark'] as const;
export function brandDesigns(colors: string[], photo: ReadyCover | null, hasMark: boolean): (Pick<Design, 'photo' | 'look'> & { key: (typeof BRAND_KEYS)[number] })[] {
  const [c1 = '#14284B', c2 = c1] = colors;
  const cover = photo ?? 'office';
  const base: DesignLook = { accent: c1, accent2: c2 };
  return [
    { key: 'calm', photo: cover, look: { ...base, logoTag: true } },
    { key: 'raised', photo: cover, look: { ...base, accent2: c1, layout: 'banner', coverH: 300, links: 'columns' } },
    { key: 'centred', photo: null, look: { ...base, layout: 'centered', coverH: 190 } },
    { key: 'plain', photo: null, look: { ...base, layout: 'minimal', links: 'rows' } },
    { key: 'photo', photo: cover, look: { ...base, layout: 'spotlight', coverH: 500 } },
    { key: 'halves', photo: cover, look: { ...base, layout: 'split', coverH: 240, links: 'columns' } },
    { key: 'pattern', photo: null, look: { ...base, cover: 'lines', logoTag: true } },
    { key: 'dark', photo: null, look: { ...base, layout: 'centered', cover: hasMark ? 'logo' : 'waves', coverH: 220, bg: '#14171C', links: 'large' } },
  ];
}

/** One more idea: a look put together at random, in the owner's own colours and font when they chose any. */
export function surprise(look: Look, coverImage: string, hasMark: boolean, pick: <T>(from: readonly T[]) => T = (from) => from[Math.floor(Math.random() * from.length)]!): Dressed {
  const layout = pick(LAYOUTS);
  const photo = layout !== 'minimal' && pick([true, true, false]) ? pick(['home', 'towers', 'office', 'dining', 'clinic', 'salon', 'gym', 'desk'] as const) : null;
  return dress(
    look,
    coverImage,
    {
      photo,
      look: {
        accent: pick(['#1F3D36', '#14284B', '#5A1F2E', '#2B2E33', '#1557E6', '#0E7C86', '#A33A17', '#FFC22E', '#F2A0C4', '#6D4AFF']),
        bg: pick([null, null, '#FAF6EF', '#14171C']),
        cover: pick(hasMark ? (['solid', 'lines', 'dots', 'waves', 'grid', 'logo'] as const) : (['solid', 'lines', 'dots', 'waves', 'grid'] as const)),
        layout,
        coverH: layout === 'spotlight' ? 500 : layout === 'centered' ? 200 : layout === 'classic' ? null : 260,
        panel: pick(['glass', 'glass', 'light', 'brand'] as const),
        font: pick(CARD_FONTS),
        links: pick(['icons', 'icons', 'rows', 'large', 'columns'] as const),
        buttons: pick(['filled', 'filled', 'outline', 'pill'] as const),
        radius: pick([0.1, 0.5, 1, 1]),
        nameSize: pick([null, null, 36]),
        logoTag: look.logoTag,
      },
    },
    true,
  );
}
