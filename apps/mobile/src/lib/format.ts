import { currentLang } from './i18n';

// Western digits in Arabic too, as on the website (apps/web/lib/format.ts).
const tag = () => (currentLang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB');

/** "3 min ago", "yesterday", in the app's language. */
export function relative(iso: string | Date, now = Date.now()): string {
  const t = new Date(iso).getTime();
  const s = Math.round((t - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(tag(), { numeric: 'auto', style: 'short' });
  const abs = Math.abs(s);
  if (abs < 60) return rtf.format(s, 'second');
  if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  if (abs < 86400 * 7) return rtf.format(Math.round(s / 86400), 'day');
  return date(iso);
}

/** "today", "yesterday", "3 days ago": how fresh something is, by calendar day. */
export function dayAgo(iso: string | Date, now = Date.now()): string {
  const day = (t: number) => {
    const d = new Date(t);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  };
  const days = day(new Date(iso).getTime()) - day(now);
  return days > -7 ? new Intl.RelativeTimeFormat(tag(), { numeric: 'auto' }).format(days, 'day') : date(iso, { day: 'numeric', month: 'short' });
}

export function date(iso: string | Date, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string {
  return new Intl.DateTimeFormat(tag(), opts).format(new Date(iso));
}

export function time(iso: string | Date): string {
  return new Intl.DateTimeFormat(tag(), { hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}

export function number(n: number): string {
  return new Intl.NumberFormat(tag()).format(n);
}

/** A sentence's first letter raised, where the language has such a thing. */
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A phone number as WhatsApp's link wants it: digits only. */
export function waDigits(phone: string): string {
  return phone.replace(/[^0-9]/g, '');
}
