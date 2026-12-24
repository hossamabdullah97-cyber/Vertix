import type { NextRequest } from 'next/server';
import { forwardedFor, type PublicCard } from '@/lib/api';
import { cardFor, pictureBytes } from '@/lib/card-picture';
import { lookOf } from '@/lib/look';
import { buildProfile } from '@/lib/profile';
import { QR_EDGE, qrArt, qrColor, qrLookOf, qrMarkOf, qrSvg } from '@/lib/qr-art';

export const runtime = 'nodejs';

/** Wide enough to print across a hand. */
const PRINT = 2000;
const SCREEN = 640;

type Sharp = (typeof import('sharp'))['default'];
/** Absent on a server it was not built for: the code is then given as a drawing. */
const sharp = async (): Promise<Sharp | null> => import('sharp').then((m) => m.default).catch(() => null);

/**
 * The card's QR code as a picture, in its own colour and with its logo or photo
 * in the middle; `?save=1` is the large one, kept as a file to print or send.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const found = await cardFor(`/c/${encodeURIComponent(slug)}`, forwardedFor(req.headers));
  if (found === 'away') return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '30' } });
  if (!found) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const at = new URL(req.url);
  const save = at.searchParams.has('save');

  // Behind a passcode only its colour is known, and its code is whole.
  const locked = 'locked' in found && found.locked;
  const card = found as PublicCard;
  const theme = (locked ? (found as { look?: unknown }).look : card.theme) as Record<string, unknown> | null;
  const look = qrLookOf(theme);
  const p = locked ? null : buildProfile({ ...card, brand: card.brand ?? null, viewLang: null });
  const src = qrMarkOf(look, { logo: p?.brand?.logo, avatar: p?.avatar });

  const draw = await sharp();
  const side = save ? PRINT : SCREEN;
  let mark: string | null = null;
  const got = src ? await pictureBytes(src, /^image\/(jpe?g|png|webp|gif|avif)$/, 5 * 1024 * 1024) : null;
  if (got) {
    // Made small and of a kind every reader of drawings knows.
    const png = draw ? await draw(Buffer.from(got.bytes)).rotate().resize(600, 600, { fit: look.mark === 'photo' ? 'cover' : 'inside' }).png().toBuffer().catch(() => null) : null;
    if (png) mark = `data:image/png;base64,${png.toString('base64')}`;
    else if (/^image\/(jpe?g|png)$/.test(got.type)) mark = `data:${got.type};base64,${Buffer.from(got.bytes).toString('base64')}`;
  }

  const proto = req.headers.get('x-forwarded-proto')?.split(',')[0] ?? at.protocol.replace(':', '');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? at.host;
  const art = qrArt(`${proto}://${host}/c/${slug}?via=qr`, look.dots, !!mark);
  const svg = qrSvg(art, { color: qrColor(look.ink, lookOf(theme).accent), side, edge: save ? QR_EDGE : 1, mark, photo: look.mark === 'photo' });
  const png = draw ? await draw(Buffer.from(svg)).png({ palette: !mark }).toBuffer().catch(() => null) : null;
  const headers = {
    // A new colour or logo shows the next time it is asked for.
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    // Opened by itself, a drawing runs nothing.
    'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'",
    'Content-Type': png ? 'image/png' : 'image/svg+xml',
    ...(save ? { 'Content-Disposition': `attachment; filename="qr-${slug.replace(/[^\w-]/g, '') || 'card'}.${png ? 'png' : 'svg'}"` } : {}),
  };
  return new Response(png ? new Uint8Array(png) : svg, { headers });
}
