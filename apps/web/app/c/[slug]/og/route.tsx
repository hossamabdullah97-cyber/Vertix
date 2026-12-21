import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';
import { SERVER_API_URL, forwardedFor, type PublicCard, type PublicCardLocked } from '@/lib/api';
import { buildProfile, initials } from '@/lib/profile';
import { readableOn, shade } from '@/lib/color';
import { PREVIEW_CTA } from '@/lib/card-preview';

export const runtime = 'edge';

const size = { width: 1200, height: 630 };

/**
 * The fonts ship with the app (assets/fonts), so Arabic names draw correctly
 * without a request to a font service. Loaded once per worker.
 */
let fontData: Promise<[ArrayBuffer, ArrayBuffer]> | null = null;
function loadFonts() {
  fontData ??= Promise.all([
    fetch(new URL('../../../../assets/fonts/IBMPlexSansArabic-Regular.ttf', import.meta.url)).then((r) => r.arrayBuffer()),
    fetch(new URL('../../../../assets/fonts/IBMPlexSansArabic-SemiBold.ttf', import.meta.url)).then((r) => r.arrayBuffer()),
  ]);
  return fontData;
}

/**
 * A photo as a data URL, or null. Fetched here, with a time limit, so a slow
 * or broken photo leaves the initials instead of failing the whole preview.
 */
async function photo(url: string, maxBytes = 2 * 1024 * 1024): Promise<string | null> {
  if (!/^https?:\/\//.test(url)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !/^image\/(jpe?g|png)$/.test(type)) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength > maxBytes) return null;
    let bin = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return `data:${type};base64,${btoa(bin)}`;
  } catch {
    return null;
  }
}

const ARABIC = /[\u0600-\u06FF]/;

/**
 * A line of text in its reading order. The image renderer measures each word
 * on its own, before Arabic letters join, and lays the words out left to
 * right; joined by non-breaking spaces, an Arabic line stays one piece, which
 * it measures and orders right. Meant for short, one-line text.
 */
function Line({ text, style }: { text: string; style: React.CSSProperties }) {
  const arabic = ARABIC.test(text);
  const shown = arabic ? text.trim().split(/\s+/).join('\u00a0') : text;
  // That early measure is about a fifth wider than the joined line it draws, and
  // the line is drawn from the box's left. Centred, the line would sit left of
  // the middle by half that slack; nudged right by a tenth of its box, it sits
  // in the middle to within a few pixels.
  return <div style={{ display: 'flex', ...(arabic ? { transform: 'translateX(10%)' } : null), ...style }}>{shown}</div>;
}

/** Cut to a length that fits one line at the given size, with an ellipsis. */
function fit(text: string, max: number) {
  return text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text;
}

function picture(node: React.ReactElement, maxAge: number) {
  const fonts = loadFonts().then(([regular, semibold]) => [
    { name: 'Plex', data: regular, weight: 400 as const },
    { name: 'Plex', data: semibold, weight: 600 as const },
  ]);
  return fonts.then(
    (f) =>
      new ImageResponse(node, {
        ...size,
        fonts: f,
        // The address carries a version of what is drawn (see card-preview.ts), so a day's
        // caching never shows an old name or photo; a card that changes gets a new address.
        headers: { 'Cache-Control': `public, max-age=${maxAge}, s-maxage=${maxAge}, stale-while-revalidate=${maxAge}` },
      }),
  );
}

/**
 * The card from the API, trying once more after a moment: null when there is
 * no such card, 'away' when the API could not answer (restarting, down).
 */
async function cardFor(apiPath: string, headers: Record<string, string>): Promise<PublicCard | PublicCardLocked | null | 'away'> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${SERVER_API_URL}${apiPath}`, { cache: 'no-store', headers, signal: AbortSignal.timeout(3000) });
      if (res.ok) return (await res.json()) as PublicCard | PublicCardLocked;
      if (res.status < 500 && res.status !== 429) return null;
    } catch {
      // not reached: try again
    }
    if (attempt === 0) await new Promise((r) => setTimeout(r, 1000));
  }
  return 'away';
}

/**
 * The picture WhatsApp, LinkedIn, iMessage and the rest show when someone
 * sends this card's link: the person, their role and company in the card's
 * own colours, and what a tap does.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const url = new URL(req.url);
  const qs = new URLSearchParams();
  const variant = url.searchParams.get('p');
  if (variant) qs.set('p', variant);
  const result = await cardFor(`/c/${encodeURIComponent(slug)}${qs.size ? `?${qs}` : ''}`, forwardedFor(req.headers));
  // Not a picture to keep: an app that caches it would show a blank card for a day.
  // Refused, it asks again on the next share.
  if (result === 'away') return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '30' } });

  // A missing or private card still gets a tidy picture, with nothing about it.
  if (!result || ('locked' in result && result.locked)) {
    return picture(
      <div style={{ display: 'flex', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', background: '#f5f4f1', fontFamily: 'Plex', fontSize: 56, fontWeight: 600, color: '#17171a' }}>
        Vertex Connect
      </div>,
      300,
    );
  }

  const card = result as PublicCard;
  const lang = url.searchParams.get('lang');
  const p = buildProfile({ ...card, brand: card.brand ?? null, viewLang: lang === 'ar' || lang === 'en' ? lang : null });
  const rtl = p.lang === 'ar';
  const dark = p.mode === 'dark';
  const fg = dark ? '#ededee' : '#17171a';
  const muted = dark ? '#a1a1a8' : '#5e5d63';
  const [avatar, logo, cover] = await Promise.all([
    p.avatar ? photo(p.avatar) : null,
    p.brand?.logo ? photo(p.brand.logo) : null,
    p.coverImage ? photo(p.coverImage, 3 * 1024 * 1024) : null,
  ]);
  const company = p.company || p.brand?.name || '';
  const host = req.headers.get('x-forwarded-host') ?? url.host;
  const link = `${host.replace(/^www\./, '')}/c/${slug}`;
  const nameSize = p.name.length > 26 ? 54 : p.name.length > 18 ? 64 : 74;
  // English lines start at the left. Arabic ones are centred: the renderer
  // cannot set Arabic flush right (see Line), and centred reads well in Arabic.
  const start = rtl ? 'center' : 'flex-start';

  return picture(
    <div style={{ display: 'flex', flexDirection: rtl ? 'row-reverse' : 'row', width: '100%', height: '100%', background: dark ? '#141416' : '#ffffff', fontFamily: 'Plex', color: fg }}>
      {/* The card's cover (its photo, or its colour), with the person on it. */}
      <div
        style={{
          display: 'flex',
          position: 'relative',
          width: 460,
          height: '100%',
          alignItems: 'center',
          justifyContent: 'center',
          background: `linear-gradient(160deg, ${shade(p.accent, 24)}, ${p.accent} 50%, ${shade(p.accent, -44)})`,
        }}
      >
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} width={460} height={630} style={{ position: 'absolute', top: 0, left: 0, objectFit: 'cover' }} alt="" />
        )}
        {cover && <div style={{ display: 'flex', position: 'absolute', top: 0, left: 0, width: 460, height: 630, background: 'rgba(0,0,0,0.28)' }} />}
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatar} width={280} height={280} style={{ borderRadius: p.circle ? 140 : 52, objectFit: 'cover', border: '8px solid rgba(255,255,255,0.95)', boxShadow: '0 24px 60px rgba(0,0,0,0.28)' }} alt="" />
        ) : (
          <div
            style={{
              display: 'flex',
              width: 280,
              height: 280,
              borderRadius: p.circle ? 140 : 52,
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(255,255,255,0.16)',
              border: '8px solid rgba(255,255,255,0.4)',
              fontSize: 112,
              fontWeight: 600,
              color: cover ? '#ffffff' : readableOn(p.accent),
            }}
          >
            {initials(p.name)}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, padding: rtl ? '76px 56px 60px' : '76px 68px 60px', alignItems: start }}>
        <div style={{ display: 'flex', flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center' }}>
          <Line text={fit(p.name, 34)} style={{ fontSize: nameSize, fontWeight: 600, lineHeight: 1.15, letterSpacing: ARABIC.test(p.name) ? 0 : -1.5 }} />
          {p.verified && (
            <div style={{ display: 'flex', width: 40, height: 40, borderRadius: 20, background: p.accent, alignItems: 'center', justifyContent: 'center', marginLeft: rtl ? 0 : 16, marginRight: rtl ? 16 : 0 }}>
              <svg width="24" height="24" viewBox="0 0 24 24">
                <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={readableOn(p.accent)} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          )}
        </div>
        {p.title && <Line text={fit(p.title, 40)} style={{ marginTop: 16, fontSize: 36, color: muted }} />}
        {company && (
          <div style={{ display: 'flex', flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', marginTop: 26 }}>
            {logo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} width={48} height={48} style={{ borderRadius: 12, objectFit: 'contain', background: '#fff', border: '1px solid rgba(0,0,0,0.08)', marginLeft: rtl ? 16 : 0, marginRight: rtl ? 0 : 16 }} alt="" />
            )}
            <Line text={fit(company, 34)} style={{ fontSize: 32, fontWeight: 600 }} />
          </div>
        )}
        <div style={{ display: 'flex', flex: 1 }} />
        {/* What a tap does, and where it goes. */}
        <div style={{ display: 'flex', flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', height: 64, padding: rtl ? '0 40px' : '0 30px', borderRadius: 32, background: p.accent, color: readableOn(p.accent), fontSize: 28, fontWeight: 600 }}>
          {/* Not beside Arabic: the slack after an Arabic line (see Line) would open a gap by the icon. */}
          {!rtl && (
            <svg width="28" height="28" viewBox="0 0 24 24" style={{ marginRight: 12 }}>
              <circle cx="10" cy="8" r="4" fill="none" stroke={readableOn(p.accent)} strokeWidth="2.2" />
              <path d="M3 20c0-3.5 3-6 7-6s7 2.5 7 6M19 8v6M16 11h6" fill="none" stroke={readableOn(p.accent)} strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          )}
          <Line text={PREVIEW_CTA[p.lang]} style={{ fontSize: 28 }} />
        </div>
        <div style={{ display: 'flex', flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', marginTop: 22, fontSize: 24, color: muted }}>
          <div style={{ display: 'flex', width: 12, height: 12, borderRadius: 6, background: p.accent, marginLeft: rtl ? 12 : 0, marginRight: rtl ? 0 : 12 }} />
          {link}
        </div>
      </div>
    </div>,
    86400,
  );
}
