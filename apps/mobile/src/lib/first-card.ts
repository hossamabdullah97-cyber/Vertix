import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from './api';
import type { CardAction, FullCard } from './card-editor';
import { stillHere, uploadImage, type Picked } from './upload';
import { withCover } from '@/web/covers';
import { configFor, FIRST_APPS, kindByKey, quickByDefault, valueProblem } from '@/web/link-kinds';

/** A picture as it is here: shown at once, and sent once there is an account to send it to. */
export interface Shot {
  /** What to show: its address on the server, or the picture itself. */
  src: string;
  /** Not on the server yet. */
  file?: Picked;
}

/** A first card as it is being made: on this phone alone until it is finished, with an account or before there is one. */
export interface FirstCard {
  fullName: string;
  title: string;
  company: string;
  photo: Shot | null;
  mobile: string;
  /** WhatsApp's own number, when it is not the mobile one. */
  whatsapp: string | null;
  /** The other apps, by their kind's key. */
  apps: Record<string, string>;
  cover: Shot | null;
  accent: string;
  /** Its three pages are done: what is missing is an account. */
  ready: boolean;
  /** What of it the server has, so that trying again makes nothing twice. */
  sent?: { id: string; actions: number };
}

export const emptyCard = (accent: string): FirstCard => ({ fullName: '', title: '', company: '', photo: null, mobile: '', whatsapp: null, apps: {}, cover: null, accent, ready: false });

/** The apps to pick from; the number makes the call and WhatsApp, and the address is for later. */
export const PICKED_APPS = FIRST_APPS.filter((key) => !['CALL', 'WHATSAPP', 'MAPS'].includes(key));

/** The script a name is written in, else the app's language. */
export const languageOf = (name: string, app: 'ar' | 'en'): 'ar' | 'en' => (/[\u0600-\u06FF]/.test(name) ? 'ar' : /[A-Za-z]/.test(name) ? 'en' : app);

/** The card's buttons, from the number and the apps; one with something wrong in it is left out. */
export function actionsOf(d: FirstCard): CardAction[] {
  const list: [string, string][] = [['WHATSAPP', (d.whatsapp ?? d.mobile).trim()], ['CALL', d.mobile.trim()], ...PICKED_APPS.map((key): [string, string] => [key, (d.apps[key] ?? '').trim()])];
  return list
    .filter(([key, v]) => v && !valueProblem(kindByKey(key)!, v))
    .map(([key, v], order) => {
      const kind = kindByKey(key)!;
      return { id: key, type: kind.type, order, isActive: true, config: { ...configFor(kind, v), isQuick: quickByDefault(kind) } };
    });
}

const themeOf = (d: FirstCard, app: 'ar' | 'en') => ({ accent: d.accent, mode: 'light', cover: 'solid', lang: languageOf(d.fullName, app), font: 'modern' });

/** The whole card as it stands, to be drawn. */
export function cardOf(d: FirstCard, app: 'ar' | 'en', base?: FullCard): FullCard {
  const vcardData = { ...base?.vcardData, fullName: d.fullName.trim(), title: d.title.trim(), company: d.company.trim(), avatar: d.photo?.src ?? '', coverImage: d.cover?.src ?? '' };
  return { id: 'new', slug: '', isPublished: false, ...base, theme: { ...base?.theme, ...themeOf(d, app) }, vcardData, sections: [], actions: actionsOf(d) } as unknown as FullCard;
}

// ---------------------------------------------------------------- kept on this phone

const KEY = 'vertex_first_card';
let held: FirstCard | null = null;
/** Without the pictures themselves, which are too large to keep there: where they are on the phone is enough. */
const light = (s: Shot | null): Shot | null => (s?.file && s.src.startsWith('data:') ? { ...s, src: s.file.uri } : s);

export function keepFirstCard(d: FirstCard) {
  held = d;
  void AsyncStorage.setItem(KEY, JSON.stringify({ ...d, photo: light(d.photo), cover: light(d.cover) })).catch(() => undefined);
}
export async function firstCard(): Promise<FirstCard | null> {
  if (held) return held;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const had = raw ? (JSON.parse(raw) as FirstCard) : null;
    // A picture the phone has cleared since is left out: it must not keep the card from being made.
    const there = async (s: Shot | null) => (s?.file && !(await stillHere(s.file)) ? null : s);
    held = had && { ...had, photo: await there(had.photo), cover: await there(had.cover) };
  } catch {
    held = null;
  }
  return held;
}
export const firstCardNow = () => held;
export function forgetFirstCard() {
  held = null;
  void AsyncStorage.removeItem(KEY).catch(() => undefined);
}

// ---------------------------------------------------------------- made on the server

const sent = async (s: Shot | null) => (s?.file ? { src: await uploadImage(s.file) } : s);

/**
 * Makes the card, or fills in `id`, and publishes it. What went through is
 * written on the draft as it goes, so trying again after a lost connection
 * carries on from there.
 */
export async function makeFirstCard(from: FirstCard, app: 'ar' | 'en', id?: string, told: (d: FirstCard) => void = () => undefined): Promise<FullCard> {
  let d = from;
  const keep = (next: Partial<FirstCard>) => told((d = { ...d, ...next }));
  if (d.photo?.file) keep({ photo: await sent(d.photo) });
  if (d.cover?.file) keep({ cover: await sent(d.cover) });
  if (!d.sent) keep({ sent: { id: id ?? (await api<FullCard>('/cards', { method: 'POST', json: { templateId: 'swiss-blue', fullName: d.fullName.trim(), ...(d.title.trim() ? { title: d.title.trim() } : {}) } })).id, actions: 0 } });
  const at = d.sent!.id;
  const base = await api<FullCard>(`/cards/${at}`);
  const { vcardData, theme, actions } = cardOf(d, app, base);
  const contact = Object.fromEntries(Object.entries({ phone: d.mobile.trim() || (d.whatsapp ?? '').trim(), email: (d.apps.EMAIL ?? '').trim(), website: (d.apps.WEBSITE ?? '').trim() }).filter(([, v]) => v));
  await api(`/cards/${at}`, { method: 'PATCH', json: { theme, vcardData: { ...(d.cover ? withCover(vcardData!, d.cover.src) : vcardData), ...contact } } });
  // One after another, in the order shown.
  for (const a of (actions ?? []).slice(d.sent!.actions)) {
    await api(`/cards/${at}/actions`, { method: 'POST', json: { type: a.type, config: a.config } });
    keep({ sent: { id: at, actions: d.sent!.actions + 1 } });
  }
  void api('/account/onboarding', { method: 'PATCH', json: { welcomed: true } }).catch(() => undefined);
  return api<FullCard>(`/cards/${at}`, { method: 'PATCH', json: { isPublished: true } });
}
