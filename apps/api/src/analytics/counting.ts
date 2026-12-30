import { Prisma } from '@vertex/db';

/**
 * What counts, and as whom: the one definition every number in the product is
 * worked out from (Home, Analytics, the phone app, goals, an occasion's
 * report, the weekly email). A number about people counts each person once in
 * its period, however often they came; the times are counted beside it.
 */

/** Doing the same thing again within this long is the same visit. */
export const VISIT_MS = 30 * 60 * 1000;
/** A chip's tap and the page it opens. */
export const TAP_MS = 2 * 60 * 1000;

/** How a lead got here when the visitor left it themselves, not typed, scanned or imported by the team. */
export const LEFT_SOURCES = ['card_form', 'meeting', 'quote', 'nfc_scan'] as const;

/** Who did it, for `events e`: the browser's visitor, or the event itself when none is known. */
export const PERSON = Prisma.sql`coalesce(e."visitorId", e.id)`;

/**
 * Leaves out, for `events e`, what the workspace's own people did. Read rather
 * than removed: a browser found to be the owner's today was theirs last week too.
 */
export const COUNTED = Prisma.sql`NOT EXISTS (
  SELECT 1 FROM visitors own JOIN memberships om ON om."userId" = own."userId" AND om."orgId" = e."orgId" AND om."deletedAt" IS NULL
  WHERE own.id = e."visitorId")`;

/** Only what happened on one member's cards, for `events e`. */
export const onCardsOf = (owner?: string) => (owner ? Prisma.sql`AND e."cardId" IN (SELECT id FROM cards WHERE "ownerId" = ${owner})` : Prisma.empty);

/** A number as people write it, whatever the country code or the digits: its last nine. */
export const phoneKeySql = (column: Prisma.Sql) => Prisma.sql`right(regexp_replace(translate(${column}, '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[^0-9]', '', 'g'), 9)`;
/** The same in code. Null when there is too little of it to tell people apart. */
export function phoneKey(phone: string | null | undefined): string | null {
  const digits = (phone ?? '')
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0))
    .replace(/\D/g, '');
  return digits.length >= 7 ? digits.slice(-9) : null;
}

/** Who a lead is, for `leads l`: the same number or email is the same person, sent twice or not. */
export const CONTACT = Prisma.sql`coalesce(nullif(${phoneKeySql(Prisma.sql`l.phone`)}, ''), nullif(lower(trim(l.email)), ''), l.id)`;
/** Whether the visitor left it themselves, for `leads l`. */
export const LEFT = Prisma.sql`l.source IN (${Prisma.join([...LEFT_SOURCES])})`;

/**
 * Programs that open a card without anyone looking at it: search engines,
 * link previews, monitors. The ones that run a page's scripts would
 * otherwise be visitors.
 */
const PROGRAMS = /(?<!cu)bot\b|crawl|spider|slurp|facebookexternalhit|facebookcatalog|meta-external|whatsapp\/|telegrambot|skypeuripreview|embedly|pinterest\/|vkshare|w3c_validator|lighthouse|pagespeed|gtmetrix|pingdom|uptime|statuscake|headless|phantomjs|puppeteer|playwright|google-inspectiontool|googleother|google-read-aloud|mediapartners|apis-google|feedfetcher|curl\/|wget\/|python-|httpx|axios\/|node-fetch|go-http-client|okhttp|java\/|libwww|scrapy|site24x7|newrelic|datadog/i;
export const isProgram = (userAgent: string | undefined | null): boolean => !!userAgent && PROGRAMS.test(userAgent);

/**
 * What an action was done to, so pressing the same button again within a
 * visit is told from pressing another. Saving the number and sharing the card
 * are one act each, however they are done.
 */
export function targetOf(type: string, metadata: Record<string, unknown> | null | undefined): string {
  if (type !== 'CLICK' || !metadata) return '';
  const text = (k: string) => (typeof metadata[k] === 'string' ? (metadata[k] as string) : '');
  return text('actionId') || text('paymentLinkId') || text('platform') || text('type') || '';
}
/** The same, of a recorded event, for `events e`. */
export const TARGET = Prisma.sql`CASE WHEN e.type = 'CLICK' THEN coalesce(nullif(e.metadata->>'actionId', ''), nullif(e.metadata->>'paymentLinkId', ''), nullif(e.metadata->>'platform', ''), nullif(e.metadata->>'type', ''), '') ELSE '' END`;
