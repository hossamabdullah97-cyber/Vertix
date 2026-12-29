import type { NextRequest } from 'next/server';
import { ANDROID_APP_FILE } from '@vertex/shared';
import { SERVER_API_URL } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** Something that only looks at a link to show what it is (WhatsApp, a search engine), rather than a person opening it. */
const LOOKING = /bot|crawl|spider|preview|whatsapp|facebookexternalhit|slack|telegram|curl|headless/i;

/**
 * One address to share for the phone app, until it is in the stores: the
 * console's Apps tab says where it leads, else the latest install file.
 */
export async function GET(req: NextRequest) {
  const ua = req.headers.get('user-agent') ?? '';
  const on = /iPhone|iPad/.test(ua) ? 'ios' : /Android/.test(ua) ? 'android' : 'desktop';
  const kept = await fetch(`${SERVER_API_URL}/app/link?on=${on}&count=${LOOKING.test(ua) ? 0 : 1}`, { cache: 'no-store', signal: AbortSignal.timeout(3000) })
    .then((r) => (r.ok ? (r.json() as Promise<{ url: string | null }>) : null))
    .catch(() => null);
  // An iPhone cannot open the Android file; until it has an app of its own, the website is what works there.
  const to = kept?.url ?? (on === 'ios' ? '/login' : ANDROID_APP_FILE);
  return new Response(null, { status: 307, headers: { Location: to, 'Cache-Control': 'no-store' } });
}
