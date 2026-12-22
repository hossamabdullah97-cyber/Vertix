import type { CardAction } from './client';
import { ACCOUNT_KEYS, accountProblem, isLink, type AccountKey } from './accounts';
import { detectMany, inputOf, kindByKey, kindOf, valueOf, valueProblem, type Found, type LinkKind } from './link-kinds';

/**
 * The card's one form: who the owner is, how to reach them, their accounts
 * and a few lines about them, filled in one screen and saved together. What
 * it starts from, what a paste fills and what saving it changes are here,
 * apart from the screen, so they can be tested.
 */
export const CONTACT_KEYS = ['CALL', 'WHATSAPP', 'EMAIL'] as const;
export type ContactKey = (typeof CONTACT_KEYS)[number];
export type LinkKey = ContactKey | AccountKey;
const LINK_KEYS: readonly LinkKey[] = [...CONTACT_KEYS, ...ACCOUNT_KEYS];
const isLinkKey = (key: string): key is LinkKey => (LINK_KEYS as readonly string[]).includes(key);

export const TEXT_KEYS = ['fullName', 'title', 'company', 'location', 'greeting', 'languages', 'responseTime'] as const;
export type TextKey = (typeof TEXT_KEYS)[number];
export type FormKey = TextKey | 'about' | LinkKey;

export type FormValues = Record<FormKey, string> & {
  /** WhatsApp is on the mobile number, so it is written once. */
  sameWhatsapp: boolean;
};
/** The button each row changes: the first of its kind, one that shows before a hidden one. */
export type FormButtons = Partial<Record<LinkKey, CardAction>>;

/** The same number, however it is spaced or prefixed ("0100…" and "+20 100…"). */
export function sameNumber(a: string, b: string): boolean {
  const bare = (v: string) => v.replace(/\D/g, '').replace(/^00/, '').replace(/^20(?=1[0125]\d{8}$)/, '').replace(/^0(?=1[0125]\d{8}$)/, '');
  return !!bare(a) && bare(a) === bare(b);
}
const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function readForm(vcard: Record<string, unknown>, actions: CardAction[], about: string): { values: FormValues; buttons: FormButtons } {
  const buttons: FormButtons = {};
  for (const a of actions) {
    const key = kindOf(a).key;
    if (!isLinkKey(key)) continue;
    const had = buttons[key];
    if (!had || (had.isActive === false && a.isActive !== false)) buttons[key] = a;
  }
  const s = (key: string) => (typeof vcard[key] === 'string' ? (vcard[key] as string) : '');
  const held = (key: LinkKey) => (buttons[key] ? valueOf(kindByKey(key)!, buttons[key]!.config) : '');
  const values = { about } as FormValues;
  for (const key of TEXT_KEYS) values[key] = s(key);
  for (const key of LINK_KEYS) values[key] = held(key);
  // A number or address saved with the contact counts, button or not.
  values.CALL ||= s('phone') || values.WHATSAPP;
  values.EMAIL ||= s('email');
  // A new card's number is taken to be on WhatsApp too, as most here are; the owner can say otherwise.
  values.sameWhatsapp = values.WHATSAPP ? sameNumber(values.WHATSAPP, values.CALL) : !values.CALL;
  return { values, buttons };
}

export type FormProblem = 'phone' | 'email' | 'spaces' | 'chars' | 'otherSite' | 'url' | null;
/** What is wrong with a row as it stands; an empty one is fine. */
export function formProblem(key: LinkKey, values: FormValues): FormProblem {
  const v = values[key];
  if (!v.trim()) return null;
  if (key === 'WHATSAPP' && values.sameWhatsapp) return null;
  if (key === 'CALL' || key === 'WHATSAPP' || key === 'EMAIL') return valueProblem(kindByKey(key)!, v) as FormProblem;
  return accountProblem(key, v);
}
export const formProblems = (values: FormValues): LinkKey[] => LINK_KEYS.filter((key) => formProblem(key, values));

export type LinkChange = { key: LinkKey; kind: LinkKind; value: string; action?: CardAction };
export type FormPlan = {
  links: LinkChange[];
  /** What changes in the saved contact; null when nothing does. */
  contact: Record<string, string> | null;
  /** The About's new text; null when it stays. */
  about: string | null;
};

/**
 * What saving the form changes, and nothing else: a row emptied removes its
 * button, one filled makes or changes it, and the number and email people
 * save with the contact follow the buttons they came from.
 */
export function planForm(before: FormValues, after: FormValues, buttons: FormButtons, vcard: Record<string, unknown>): FormPlan {
  const s = (key: string) => (typeof vcard[key] === 'string' ? (vcard[key] as string).trim() : '');
  const links: LinkChange[] = [];
  for (const key of LINK_KEYS) {
    const kind = kindByKey(key)!;
    const action = buttons[key];
    if (key === 'WHATSAPP') {
      const value = (after.sameWhatsapp ? after.CALL : after.WHATSAPP).trim();
      const had = action ? before.WHATSAPP.trim() : '';
      // The same number spaced another way is not a change, unless it was retyped here.
      if (value === had || (after.sameWhatsapp && before.sameWhatsapp && after.CALL.trim() === before.CALL.trim() && action)) continue;
      if (action || value) links.push({ key, kind, value, action });
      continue;
    }
    const value = after[key].trim();
    if (value === before[key].trim()) continue;
    // Someone reached on WhatsApp only, by choice, does not get a Call button for correcting the number.
    if (key === 'CALL' && !action && before.CALL.trim() && buttons.WHATSAPP) continue;
    if (action || value) links.push({ key, kind, value, action });
  }

  const contact: Record<string, string> = {};
  for (const key of TEXT_KEYS) if (after[key].trim() !== before[key].trim()) contact[key] = after[key].trim();
  // The saved contact's own number is kept when the owner made it a different one.
  const number = (v: FormValues) => v.CALL.trim() || (v.sameWhatsapp ? '' : v.WHATSAPP.trim());
  const [phone, email] = [number(after), after.EMAIL.trim()];
  if (phone !== number(before) && phone !== s('phone') && (!s('phone') || sameNumber(s('phone'), number(before)))) contact.phone = phone;
  if (email !== before.EMAIL.trim() && email !== s('email') && (!s('email') || sameText(s('email'), before.EMAIL))) contact.email = email;

  const about = after.about.trim();
  return { links, contact: Object.keys(contact).length ? contact : null, about: about === before.about.trim() ? null : about };
}
export const isEmptyPlan = (p: FormPlan) => !p.links.length && !p.contact && p.about === null;

/**
 * The saved contact after one button is changed on its own: the number or
 * email in it follows when it was the one that button held.
 */
export function contactAfter(vcard: Record<string, unknown>, actions: CardAction[], action: CardAction | undefined, kind: LinkKind, config: Record<string, unknown>): Record<string, string> {
  const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  if (kind.type === 'CALL' || kind.type === 'WHATSAPP') {
    const next = s(config.phone);
    const saved = s(vcard.phone);
    if (!next || next === saved) return {};
    if (!saved) return { phone: next };
    // Another button may still hold the saved number: a Call beside this WhatsApp.
    const elsewhere = actions.some((a) => a.id !== action?.id && a.type === 'CALL' && sameNumber(s(a.config.phone), saved));
    return action && sameNumber(s(action.config.phone), saved) && !elsewhere ? { phone: next } : {};
  }
  if (kind.type === 'EMAIL') {
    const next = s(config.email);
    const saved = s(vcard.email);
    if (!next || next === saved) return {};
    return !saved || (action && sameText(s(action.config.email), saved)) ? { email: next } : {};
  }
  return {};
}

export type Placed = {
  values: Partial<Record<LinkKey, string>>;
  /** Rows other than the one pasted in that were filled. */
  elsewhere: LinkKey[];
  /** Rows left as they were, holding something else already. */
  taken: LinkKey[];
  /** What the form has no row for (a Telegram, a map), to become a button of its own. */
  others: Found[];
};

/** A found link's value without the tracking an app adds to it (?igsh=…, ?_t=…). */
const clean = (f: Found): Found =>
  inputOf(f.kind) === 'handle' && !/profile\.php/i.test(f.value) ? { ...f, value: f.value.replace(/[?#].*$/, '').replace(/\/+$/, '') } : f;

/**
 * What a paste fills, whichever row it lands in: each link, number and email
 * in it goes to its own row, so pasting in the wrong one, or a whole bio at
 * once, simply works. Null when it is plain text for the field itself (a
 * username).
 */
export function placePaste(text: string, at: LinkKey, values: FormValues): Placed | null {
  const v = text.trim();
  const number = /^(\+|0)[\d().-]{7,}$/.test(v);
  // "mona.me" is a username in a network's row; only a scheme, www. or a path makes it a link there.
  if (!/\s/.test(v) && !isLink(v) && !/@[^@]+\./.test(v) && (!number || at === 'CALL' || at === 'WHATSAPP')) return null;
  const found = detectMany(v).map(clean);
  if (!found.length) return null;
  const out: Placed = { values: {}, elsewhere: [], taken: [], others: [] };
  const now = (key: LinkKey) => out.values[key] ?? values[key];
  for (const f of found) {
    const key = f.kind.key;
    // A number is found as a WhatsApp and a call at once: the form writes it once, in the row it is for.
    const both = (key === 'WHATSAPP' || key === 'CALL') && found.filter((x) => x.value === f.value && (x.kind.key === 'WHATSAPP' || x.kind.key === 'CALL')).length > 1;
    if (both && key !== (at === 'WHATSAPP' ? 'WHATSAPP' : 'CALL')) continue;
    if (!isLinkKey(key)) {
      out.others.push(f);
      continue;
    }
    if (key === at && out.values[key] === undefined) out.values[key] = f.value;
    else if (!now(key).trim()) {
      out.values[key] = f.value;
      out.elsewhere.push(key);
    } else if (key === 'CALL' || key === 'WHATSAPP' ? sameNumber(now(key), f.value) : sameText(now(key), f.value)) continue;
    else if (key === 'WEBSITE') out.others.push(f);
    else out.taken.push(key);
  }
  return out;
}
