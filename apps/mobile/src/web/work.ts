// Copied from apps/web/lib/work.ts by scripts/sync-web.mjs: change it there.
import type { SectionType } from './shared';

/**
 * What a business shows of its work: the kinds of section a card can have,
 * and, for each trade, which of them it needs first and what it calls them.
 * The names are written on the card in the card's own language, so both
 * languages are here rather than with the app's own wording.
 */

export type Lang = 'en' | 'ar';
type Words = { en: string; ar: string };

export const WORK_KINDS = ['PORTFOLIO', 'PROJECTS', 'VIDEO', 'MENU', 'FILE', 'OFFERS', 'HOURS', 'BRANCHES', 'BOOKING', 'REVIEWS', 'BEFORE_AFTER', 'TEAM', 'CLIENTS', 'CREDENTIALS', 'FAQ', 'SOCIAL'] as const satisfies readonly SectionType[];
export type WorkKind = (typeof WORK_KINDS)[number];
export const isWorkKind = (v: unknown): v is WorkKind => WORK_KINDS.includes(v as WorkKind);

/** What each is called when its trade has no word of its own, or the owner has not given one. */
const NAMES: Record<WorkKind, Words> = {
  PORTFOLIO: { en: 'Gallery', ar: 'معرض الصور' },
  PROJECTS: { en: 'My work', ar: 'أعمالي' },
  VIDEO: { en: 'Videos', ar: 'فيديوهات' },
  MENU: { en: 'Services and prices', ar: 'الخدمات والأسعار' },
  FILE: { en: 'Files', ar: 'ملفات' },
  OFFERS: { en: 'Offers', ar: 'عروض' },
  HOURS: { en: 'Opening hours', ar: 'مواعيد العمل' },
  BRANCHES: { en: 'Branches', ar: 'الفروع' },
  BOOKING: { en: 'Booking', ar: 'الحجز' },
  REVIEWS: { en: 'What clients say', ar: 'آراء العملاء' },
  BEFORE_AFTER: { en: 'Before and after', ar: 'قبل وبعد' },
  TEAM: { en: 'The team', ar: 'فريق العمل' },
  CLIENTS: { en: 'Clients', ar: 'عملاؤنا' },
  CREDENTIALS: { en: 'Certifications', ar: 'الشهادات' },
  FAQ: { en: 'Questions', ar: 'أسئلة متكررة' },
  SOCIAL: { en: 'Text', ar: 'نص' },
};

export const TRADES = ['food', 'company', 'property', 'health', 'creative', 'beauty', 'shop', 'gym', 'teaching', 'building', 'law'] as const;
export type Trade = (typeof TRADES)[number];
export const isTrade = (v: unknown): v is Trade => TRADES.includes(v as Trade);

interface TradeWork {
  label: Words;
  /** Its sections, the most useful first. */
  kinds: WorkKind[];
  names?: Partial<Record<WorkKind, Words>>;
  /** The card's first button, while the owner has not picked one; saving the number where there is none. */
  main?: 'menu' | 'booking' | 'whatsapp' | 'projects';
  /** What the button to the menu says. */
  menu?: Words;
  /** What a new booking button says. */
  book?: Words;
}
const w = (en: string, ar: string): Words => ({ en, ar });

export const TRADE_WORK: Record<Trade, TradeWork> = {
  food: { label: w('Restaurant or café', 'مطعم أو مقهى'), kinds: ['MENU', 'PORTFOLIO', 'HOURS', 'OFFERS', 'BOOKING', 'BRANCHES', 'VIDEO', 'REVIEWS'], names: { MENU: w('Menu', 'قائمة الطعام'), BOOKING: w('Book or order', 'احجز أو اطلب') }, main: 'menu', menu: w('See the menu', 'شاهد القائمة'), book: w('Book a table', 'احجز طاولة') },
  company: { label: w('Company', 'شركة'), kinds: ['PROJECTS', 'FILE', 'CLIENTS', 'TEAM', 'VIDEO', 'BRANCHES', 'CREDENTIALS'], names: { PROJECTS: w('Our projects', 'مشروعاتنا'), FILE: w('Company profile', 'ملف الشركة') } },
  property: { label: w('Property', 'عقارات'), kinds: ['PROJECTS', 'VIDEO', 'PORTFOLIO', 'FILE', 'BOOKING', 'BRANCHES', 'REVIEWS'], names: { PROJECTS: w('Available units', 'الوحدات المتاحة'), FILE: w('Brochure', 'كتالوج المشروع'), BOOKING: w('Book a viewing', 'احجز معاينة') }, main: 'booking', book: w('Book a viewing', 'احجز معاينة') },
  health: { label: w('Clinic', 'عيادة'), kinds: ['MENU', 'BEFORE_AFTER', 'HOURS', 'BOOKING', 'CREDENTIALS', 'FAQ', 'BRANCHES', 'REVIEWS'], names: { BOOKING: w('Appointments', 'حجز الكشف') }, main: 'booking', menu: w('See the prices', 'شاهد الأسعار'), book: w('Book an appointment', 'احجز كشفًا') },
  creative: { label: w('Photographer or designer', 'مصوّر أو مصمم'), kinds: ['PROJECTS', 'PORTFOLIO', 'VIDEO', 'MENU', 'CLIENTS', 'REVIEWS', 'BOOKING'], names: { MENU: w('Packages', 'الباقات') }, main: 'whatsapp', menu: w('See the packages', 'شاهد الباقات') },
  beauty: { label: w('Salon', 'صالون'), kinds: ['MENU', 'BEFORE_AFTER', 'PORTFOLIO', 'HOURS', 'OFFERS', 'BOOKING', 'REVIEWS'], main: 'booking', menu: w('See the prices', 'شاهد الأسعار'), book: w('Book a visit', 'احجز موعدًا') },
  shop: { label: w('Shop', 'متجر'), kinds: ['MENU', 'OFFERS', 'PORTFOLIO', 'HOURS', 'BRANCHES', 'REVIEWS'], names: { MENU: w('Products', 'المنتجات') }, main: 'menu', menu: w('See the products', 'شاهد المنتجات') },
  gym: { label: w('Gym or trainer', 'صالة رياضية أو مدرب'), kinds: ['MENU', 'BEFORE_AFTER', 'VIDEO', 'HOURS', 'TEAM', 'OFFERS', 'REVIEWS'], names: { MENU: w('Memberships', 'الاشتراكات'), TEAM: w('Trainers', 'المدربون') }, main: 'menu', menu: w('See memberships', 'شاهد الاشتراكات') },
  teaching: { label: w('Teacher or academy', 'مدرّس أو أكاديمية'), kinds: ['MENU', 'VIDEO', 'CREDENTIALS', 'FAQ', 'HOURS', 'REVIEWS'], names: { MENU: w('Courses', 'الدورات') }, main: 'menu', menu: w('See the courses', 'شاهد الدورات') },
  building: { label: w('Contractor or craftsman', 'مقاول أو حِرَفي'), kinds: ['PROJECTS', 'BEFORE_AFTER', 'PORTFOLIO', 'MENU', 'BRANCHES', 'REVIEWS'], names: { PROJECTS: w('Our work', 'أعمالنا'), MENU: w('Services', 'الخدمات') }, main: 'whatsapp', menu: w('See the services', 'شاهد الخدمات') },
  law: { label: w('Lawyer or consultant', 'محامٍ أو استشاري'), kinds: ['MENU', 'CREDENTIALS', 'FAQ', 'BOOKING', 'SOCIAL', 'BRANCHES'], names: { MENU: w('Our services', 'خدماتنا') }, main: 'booking', menu: w('See the services', 'شاهد الخدمات'), book: w('Book a consultation', 'احجز استشارة') },
};
/** Offered to whoever has not said what they do. */
export const ANY_TRADE: WorkKind[] = ['PORTFOLIO', 'PROJECTS', 'VIDEO', 'FILE', 'MENU'];

export const workName = (kind: WorkKind, trade: Trade | null, lang: Lang) => ((trade && TRADE_WORK[trade].names?.[kind]) || NAMES[kind])[lang];
export const menuLabel = (trade: Trade | null, lang: Lang) => ((trade && TRADE_WORK[trade].menu) || w('See the prices', 'شاهد الأسعار'))[lang];
export const bookLabel = (trade: Trade | null, lang: Lang) => ((trade && TRADE_WORK[trade].book) || w('Book now', 'احجز الآن'))[lang];
export const projectsLabel = (trade: Trade | null, lang: Lang) => ({ en: `See: ${workName('PROJECTS', trade, 'en')}`, ar: `شاهد ${workName('PROJECTS', trade, 'ar')}` })[lang];

/** The order a trade reads in: its own sections first, then the rest. */
export function workOrder(trade: Trade | null): WorkKind[] {
  const first = trade ? TRADE_WORK[trade].kinds : ANY_TRADE;
  return [...first, ...WORK_KINDS.filter((k) => !first.includes(k))];
}

/* ------------------------------------------------------------------------- */
/* What each kind holds                                                        */

type Bag = Record<string, unknown>;
const bag = (v: unknown): Bag => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Bag) : {});
export const textOf = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const list = (v: unknown): Bag[] => (Array.isArray(v) ? v.map(bag) : []);
const pictures = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x) : []);

/** An address safe to open from a card: a web page, a call or an email; a bare domain gets its https. */
export function safeHref(raw: unknown): string | null {
  const v = textOf(raw);
  if (!v || /[\s<>"]/.test(v)) return null;
  if (/^(https?:\/\/|tel:|mailto:|\/uploads\/)/i.test(v)) return v;
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return null;
  return /^[^/]+\.[^/]+/.test(v) ? `https://${v}` : null;
}

export interface Item {
  id?: string;
  [key: string]: unknown;
}
/** Where a kind keeps its list, and what makes an entry of it worth showing. */
const LISTS: Partial<Record<WorkKind, { key: string; shows: (x: Bag) => boolean }>> = {
  PROJECTS: { key: 'items', shows: (x) => !!textOf(x.name) || !!textOf(x.image) },
  MENU: { key: 'items', shows: (x) => !!textOf(x.name) },
  FILE: { key: 'items', shows: (x) => !!safeHref(x.url) },
  OFFERS: { key: 'items', shows: (x) => !!textOf(x.name) },
  BRANCHES: { key: 'items', shows: (x) => !!textOf(x.name) || !!textOf(x.address) },
  REVIEWS: { key: 'items', shows: (x) => !!textOf(x.text) },
  BEFORE_AFTER: { key: 'items', shows: (x) => !!textOf(x.before) && !!textOf(x.after) },
  TEAM: { key: 'items', shows: (x) => !!textOf(x.name) },
  CREDENTIALS: { key: 'items', shows: (x) => !!textOf(x.name) },
  FAQ: { key: 'items', shows: (x) => !!textOf(x.question) },
};

/** The entries of a section, all of them; for the editor. */
export function itemsOf(kind: WorkKind, content: Bag): Item[] {
  if (kind === 'VIDEO') {
    const many = list(content.videos);
    // One video was all a section held before.
    return many.length ? many : textOf(content.videoUrl) ? [{ url: content.videoUrl, name: '' }] : [];
  }
  if (kind === 'BOOKING') {
    const many = list(content.buttons);
    return many.length ? many : textOf(content.bookingUrl) || textOf(content.buttonLabel) ? [{ url: content.bookingUrl, label: content.buttonLabel }] : [];
  }
  const at = LISTS[kind];
  return at ? list(content[at.key]) : [];
}

/** The entries a visitor sees. */
export function shownItems(kind: WorkKind, content: Bag): Item[] {
  if (kind === 'VIDEO') return itemsOf(kind, content).filter((x) => !!safeHref(x.url));
  if (kind === 'BOOKING') return itemsOf(kind, content).filter((x) => !!safeHref(x.url));
  const at = LISTS[kind];
  return itemsOf(kind, content).filter((x) => !at || at.shows(x));
}
export const imagesOf = (kind: WorkKind, content: Bag): string[] => pictures(kind === 'CLIENTS' ? content.logos : content.images);

/** What the entries are stored as, with what an older reader of the card looks for beside them. */
export function withItems(kind: WorkKind, content: Bag, items: Item[]): Bag {
  if (kind === 'VIDEO') return { ...content, videos: items, videoUrl: textOf(items[0]?.url) };
  if (kind === 'BOOKING') return { ...content, buttons: items, bookingUrl: textOf(items[0]?.url), buttonLabel: textOf(items[0]?.label) };
  return { ...content, items };
}

/** How much a section shows: nothing in it, and the card leaves it out. */
export function amountOf(kind: WorkKind, content: Bag): number {
  if (kind === 'PORTFOLIO' || kind === 'CLIENTS') return imagesOf(kind, content).length;
  if (kind === 'HOURS') return daysOf(content).filter((d) => d.on).length;
  if (kind === 'SOCIAL') return textOf(content.body) ? 1 : 0;
  return shownItems(kind, content).length;
}

/* ------------------------------------------------------------------------- */
/* Opening hours                                                               */

export interface Day {
  on: boolean;
  from: string;
  to: string;
}
/** The week as it is read here, Saturday first; each with JavaScript's own number for the day. */
export const WEEK = [6, 0, 1, 2, 3, 4, 5] as const;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export function daysOf(content: Bag): Day[] {
  const stored = Array.isArray(content.days) ? content.days.map(bag) : [];
  return WEEK.map((_, i) => {
    const d = stored[i] ?? {};
    const time = (v: unknown, or: string) => (typeof v === 'string' && TIME.test(v) ? v : or);
    return { on: d.on === true, from: time(d.from, '10:00'), to: time(d.to, '22:00') };
  });
}
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

/**
 * Whether the place is open at a moment, where it stands: until when, or
 * when it opens today. A day that closes after midnight runs into the next.
 */
export function openAt(days: Day[], at: Date, timeZone?: string): { open: boolean; until?: string; opens?: string } {
  let parts: Record<string, string>;
  const read = (zone?: string) =>
    Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at).map((p) => [p.type, p.value]));
  try {
    parts = read(timeZone);
  } catch {
    parts = read();
  }
  const today = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'].indexOf(parts.weekday!);
  const now = Number(parts.hour) * 60 + Number(parts.minute);
  const late = (d: Day) => minutes(d.to) <= minutes(d.from);
  const before = days[(today + 6) % 7]!;
  if (before.on && late(before) && now < minutes(before.to)) return { open: true, until: before.to };
  const day = days[today]!;
  if (!day.on) return { open: false };
  if (now >= minutes(day.from) && (late(day) || now < minutes(day.to))) return { open: true, until: day.to };
  return now < minutes(day.from) ? { open: false, opens: day.from } : { open: false };
}

/** "22:30" as people say it: "10:30 PM", "10:30 م". */
export function sayTime(t: string, lang: Lang): string {
  const [h, m] = [Number(t.slice(0, 2)), t.slice(3)];
  return `${h % 12 || 12}${m === '00' ? '' : `:${m}`} ${lang === 'ar' ? (h < 12 ? 'ص' : 'م') : h < 12 ? 'AM' : 'PM'}`;
}

/** An offer's last day is a day it still holds. */
export const isOver = (until: unknown, now: Date): boolean => {
  const day = textOf(until);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && new Date(`${day}T23:59:59`) < now;
};

/* ------------------------------------------------------------------------- */
/* A menu written or pasted at once                                            */

export const CURRENCIES = ['EGP', 'SAR', 'AED', 'KWD', 'QAR', 'BHD', 'OMR', 'JOD', 'USD', 'EUR'] as const;
const SIGNS: Partial<Record<string, string>> = { EGP: 'ج.م', SAR: 'ر.س', AED: 'د.إ', KWD: 'د.ك', QAR: 'ر.ق', BHD: 'د.ب', OMR: 'ر.ع', JOD: 'د.أ' };
export const currencySign = (code: unknown, lang: Lang) => {
  const c = CURRENCIES.find((x) => x === code) ?? 'EGP';
  return c === 'USD' ? '$' : c === 'EUR' ? '€' : lang === 'ar' ? SIGNS[c]! : c;
};

const MONEY = String.raw`(?:ج\.?\s?م?\.?|جنيه|ر\.?س\.?|ريال|د\.?إ\.?|درهم|egp|le|l\.e\.?|sar|aed|usd|\$|€)`;
const PRICE_LAST = new RegExp(String.raw`^(.*?[^\d\s.])[\s\-–—:.،,|_]*?(\d+(?:\.\d+)?)\s*${MONEY}?$`, 'i');
const PRICE_FIRST = new RegExp(String.raw`^(\d+(?:\.\d+)?)\s*(${MONEY})?\s+(.+)$`, 'i');
/**
 * A list as someone has it in a message or a document: each line with a
 * price is an entry, and one without is the heading of those after it.
 */
export function parseMenu(text: string): { name: string; price: string; group: string }[] {
  let group = '';
  const out: { name: string; price: string; group: string }[] = [];
  const plain = text.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.');
  for (const raw of plain.split(/\r?\n/)) {
    const line = raw.replace(/^\s*(?:[•*\-–]|\d{1,2}[.)\-](?=\s))\s*/, '').trim();
    if (!line) continue;
    const last = line.match(PRICE_LAST);
    const first = last ? null : line.match(PRICE_FIRST);
    // "3 pieces" is not three pounds: a price first has its currency, or is no small number.
    const [name, price] = last ? [last[1]!, last[2]!] : first && (first[2] || Number(first[1]) >= 10) ? [first[3]!, first[1]!] : ['', ''];
    const clean = name.replace(/[\s\-–—:.،,|_]+$/, '').trim();
    if (clean) out.push({ name: clean, price, group });
    else group = line.replace(/[:\s]+$/, '');
  }
  return out;
}
