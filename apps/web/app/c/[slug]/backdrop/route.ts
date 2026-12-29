import type { NextRequest } from 'next/server';
import { forwardedFor, type PublicCard } from '@/lib/api';
import { BACKDROP_CTA, BACKDROP_SIZE, backdropOptions } from '@/lib/backdrop';
import { drawBackdrop } from '@/lib/backdrop-draw';
import { cardFor, pictureBytes } from '@/lib/card-picture';
import { buildProfile } from '@/lib/profile';

export const runtime = 'nodejs';

const PICTURE = /^image\/(jpe?g|png|webp|gif|avif)$/;
const bytesOf = async (url: string | null | undefined) => {
  const got = url ? await pictureBytes(url, PICTURE, 8 * 1024 * 1024) : null;
  return got ? Buffer.from(got.bytes) : null;
};
const none = (status: number) => new Response(null, { status, headers: { 'Cache-Control': 'no-store', ...(status === 503 ? { 'Retry-After': '30' } : {}) } });

/**
 * A live card as what stands behind its owner in a video call; `?save=1` gives
 * it as a file, `?w=` a smaller one to look at (see lib/backdrop.ts).
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const at = new URL(req.url);
  const found = await cardFor(`/c/${encodeURIComponent(slug)}`, forwardedFor(req.headers));
  if (found === 'away') return none(503);
  // Behind a passcode nothing of a card is shown.
  if (!found || ('locked' in found && found.locked)) return none(404);
  const sharp = await import('sharp').then((m) => m.default).catch(() => null);
  if (!sharp) return none(503);

  const card = found as PublicCard;
  const lang = at.searchParams.get('lang');
  const p = buildProfile({ ...card, brand: card.brand ?? null, viewLang: lang === 'ar' || lang === 'en' ? lang : null });
  const options = backdropOptions(Object.fromEntries(at.searchParams));
  const [logo, photo] = await Promise.all([options.hide.includes('logo') ? null : bytesOf(p.brand?.logo), options.style === 'photo' ? bytesOf(p.coverImage) : null]);
  const proto = req.headers.get('x-forwarded-proto')?.split(',')[0] ?? at.protocol.replace(':', '');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? at.host;

  const png = await drawBackdrop(
    sharp,
    { name: p.name, job: p.title, company: p.company || p.brand?.name || '', accent: p.accent, rtl: p.lang === 'ar', qr: p.qr, url: `${proto}://${host}/c/${slug}?via=video`, link: `${host.replace(/^www\./, '')}/c/${slug}`, cta: BACKDROP_CTA[p.lang], logo, photo },
    options,
  ).catch((e: Error) => (console.error(`backdrop ${slug}: ${e.message}`), null));
  if (!png) return none(503);
  const width = Number(at.searchParams.get('w'));
  const body = width >= 160 && width < BACKDROP_SIZE.width ? await sharp(png).resize(Math.round(width)).jpeg({ quality: 86 }).toBuffer() : png;
  return new Response(new Uint8Array(body), {
    headers: {
      'Content-Type': body === png ? 'image/png' : 'image/jpeg',
      // A new name or colour shows the next time it is asked for.
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      ...(at.searchParams.has('save') ? { 'Content-Disposition': `attachment; filename="vertex-background-${slug.replace(/[^\w-]/g, '') || 'card'}.png"` } : {}),
    },
  });
}
