import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';
import { forwardedFor, type PublicCard } from '@/lib/api';
import { cardFor, loadFonts, photo, pictureBytes } from '@/lib/card-picture';
import { textOn } from '@/lib/color';
import { buildProfile, initials } from '@/lib/profile';

export const runtime = 'edge';

const SIZE = 192;
const KEEP = { 'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400' };
const none = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });

/**
 * The person's photo already cut to its circle (or rounded square), on
 * nothing, for their email signature: Outlook draws a plain square whatever
 * the message asks for. Their initials when the card has no photo.
 *
 * `?of=logo` is the company's logo as it is. Both from this address, as sent
 * mail keeps it for years: where the files are stored can change behind it.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const found = await cardFor(`/c/${encodeURIComponent(slug)}`, forwardedFor(req.headers));
  if (found === 'away') return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '30' } });
  // No such card, or one behind a passcode: nothing about it is shown.
  if (!found || ('locked' in found && found.locked)) return none();
  const card = found as PublicCard;
  const query = new URL(req.url).searchParams;
  const lang = query.get('lang');
  const p = buildProfile({ ...card, brand: card.brand ?? null, viewLang: lang === 'ar' || lang === 'en' ? lang : null });
  if (query.get('of') === 'logo') {
    const logo = p.brand?.logo ? await pictureBytes(p.brand.logo, /^image\/(jpe?g|png|gif|webp)$/) : null;
    return logo ? new Response(logo.bytes, { headers: { ...KEEP, 'Content-Type': logo.type, 'X-Content-Type-Options': 'nosniff' } }) : none();
  }
  const src = p.avatar ? await photo(p.avatar) : null;
  // A photo this cannot redraw (a WebP, or its store is away): better told than shown as initials.
  if (p.avatar && !src) return none();
  const radius = p.circle ? SIZE / 2 : 44;
  const fonts = src ? undefined : [{ name: 'Plex', data: (await loadFonts())[1], weight: 600 as const }];
  return new ImageResponse(
    src ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} width={SIZE} height={SIZE} style={{ borderRadius: radius, objectFit: 'cover' }} alt="" />
    ) : (
      <div style={{ display: 'flex', width: SIZE, height: SIZE, borderRadius: radius, alignItems: 'center', justifyContent: 'center', background: p.accent, color: textOn(p.accent), fontFamily: 'Plex', fontWeight: 600, fontSize: 76 }}>{initials(p.name)}</div>
    ),
    { width: SIZE, height: SIZE, ...(fonts ? { fonts } : {}), headers: KEEP },
  );
}
