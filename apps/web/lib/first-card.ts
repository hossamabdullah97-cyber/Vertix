import { useSyncExternalStore } from 'react';
import type { Card, CardAction } from './client';
import { configFor, FIRST_APPS, kindByKey, quickByDefault } from './link-kinds';
import { forgetTriedCard, isArabic, lookPhoto, triedCard, tryLook } from './try-card';
import { CARD_COLORS, withCover } from './covers';

/**
 * A first card made before there is an account (/start), whole and in the
 * visitor's own browser: signing up is what saves it. For a day at most, like
 * the one tried on the home page (lib/try-card.ts): it is for the person who
 * just made it, not whoever uses the browser next.
 */
export type FirstCard = {
  fullName: string;
  nameAlt: string;
  title: string;
  company: string;
  location: string;
  /** A picture is itself here (a data: address) until there is an account to upload it to. */
  avatar: string;
  cover: Record<string, string>;
  mobile: string;
  whatsapp: string;
  waSame: boolean;
  apps: Record<string, string>;
  /** The colour picked; null is the default one. */
  accent: string | null;
  /** Its steps are done: what is missing is an account. */
  ready: boolean;
};

const KEY = 'vertex_first_card';
const KEEP_MS = 24 * 3600_000;
const READY_MS = 2 * 3600_000;
const EMPTY: FirstCard = { fullName: '', nameAlt: '', title: '', company: '', location: '', avatar: '', cover: {}, mobile: '', whatsapp: '', waSame: true, apps: {}, accent: null, ready: false };

export function keepFirstCard(card: FirstCard) {
  const at = Date.now();
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...card, at }));
  } catch {
    try {
      // No room for the pictures: the words are what took the typing.
      localStorage.setItem(KEY, JSON.stringify({ ...card, avatar: '', cover: {}, at }));
    } catch {
      /* no storage: sign-up starts empty, as it did */
    }
  }
}

export function firstCard(now = Date.now(), within = KEEP_MS): FirstCard | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as (Partial<FirstCard> & { at?: number }) | null;
    if (!v || typeof v.at !== 'number' || now - v.at > within || now < v.at) return null;
    const { at: _, ...card } = v;
    return { ...EMPTY, ...card };
  } catch {
    return null;
  }
}
/** Made and waiting for an account. Only for as long as signing up takes: whoever signs in here later is not its maker. */
export const readyCard = (now = Date.now()) => {
  const card = firstCard(now, READY_MS);
  return card?.ready && card.fullName.trim() ? card : null;
};

export function forgetFirstCard() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing was kept */
  }
}

/** What /start opens with: the card begun there before, else the one tried on the home page. */
export function begunCard(): FirstCard | null {
  const had = firstCard();
  const tried = triedCard();
  // Carried on with from here: written again on the home page, it is the newer one.
  forgetTriedCard();
  if (had) return tried?.name ? { ...had, fullName: tried.name, title: tried.title || had.title } : had;
  if (!tried) return null;
  const look = tryLook(tried.look);
  const photo = lookPhoto(look);
  return { ...EMPTY, fullName: tried.name, title: tried.title, accent: look.accent, cover: photo ? withCover({}, photo) : {} };
}

/** The apps to pick from; the number makes the call and WhatsApp, and the address is for later. */
export const FIRST_PICKS = FIRST_APPS.filter((key) => !['CALL', 'WHATSAPP', 'MAPS'].includes(key));

/** The card's apps: the number's first, then the others in the order shown. */
export function firstActions({ mobile, whatsapp, waSame, apps }: Pick<FirstCard, 'mobile' | 'whatsapp' | 'waSame' | 'apps'>): CardAction[] {
  const list: [string, string][] = [
    ['WHATSAPP', (waSame ? mobile : whatsapp).trim()],
    ['CALL', mobile.trim()],
    ...FIRST_PICKS.map((key): [string, string] => [key, (apps[key] ?? '').trim()]),
  ];
  return list
    .filter(([, value]) => value)
    .map(([key, value], order) => {
      const kind = kindByKey(key)!;
      return { id: key, type: kind.type, order, isActive: true, config: { ...configFor(kind, value), isQuick: quickByDefault(kind) } };
    });
}

/** The whole card as kept, to be drawn. */
export function cardOf(c: FirstCard): { draft: Card; actions: CardAction[] } {
  const draft = {
    id: 'new',
    slug: '',
    ownerId: '',
    templateId: 'swiss-blue',
    isPublished: false,
    theme: { accent: c.accent ?? CARD_COLORS[4].toLowerCase(), mode: 'light', cover: 'solid', lang: isArabic(c.fullName) ? 'ar' : 'en', font: 'modern' },
    vcardData: { ...c.cover, fullName: c.fullName.trim(), title: c.title.trim(), company: c.company.trim(), location: c.location.trim(), avatar: c.avatar },
  } as unknown as Card;
  return { draft, actions: firstActions(c) };
}

const never = () => () => undefined;
let seen: { raw: string | null; card: FirstCard | null } = { raw: null, card: null };
/** The finished card waiting for an account, once the page is in the browser. */
export const useReadyCard = () =>
  useSyncExternalStore(
    never,
    () => {
      let raw: string | null = null;
      try {
        raw = localStorage.getItem(KEY);
      } catch {
        /* none */
      }
      if (raw !== seen.raw) seen = { raw, card: readyCard() };
      return seen.card;
    },
    () => null,
  );

const LARGE = 350_000;
/** A chosen picture as its own address, small enough to keep in the browser. */
export async function pictureHere(file: File): Promise<string> {
  let blob: Blob = file;
  if (file.size > LARGE) {
    const img = await createImageBitmap(file);
    const by = Math.min(1, 1500 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * by);
    canvas.height = Math.round(img.height * by);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    blob = (await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85))) ?? file;
  }
  return new Promise((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** The file such an address stands for, to upload. */
export function pictureFile(data: string): File {
  const type = /^data:([^;,]+)/.exec(data)?.[1] ?? 'image/jpeg';
  const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  return new File([bytes], `photo.${type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : type === 'image/gif' ? 'gif' : 'jpg'}`, { type });
}
