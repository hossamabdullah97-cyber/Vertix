import { SERVER_API_URL, forwardedFor } from '@/lib/api';

/**
 * The card's contact file, from this site rather than the API's, so the
 * service worker can keep it with the card: "Save contact" then works on a
 * phone that has since lost its connection. The API makes it; this passes it
 * on, with the query (a variant's key, a passcode, the language) untouched.
 */
export async function GET(req: Request, props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const url = new URL(req.url);
  let res: Response | null = null;
  // Once more after a moment when the API is restarting (a deploy), so "Save contact" rides it out.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      res = await fetch(`${SERVER_API_URL}/c/${encodeURIComponent(params.slug)}/vcard${url.search}`, {
        cache: 'no-store',
        headers: forwardedFor(req.headers),
        signal: AbortSignal.timeout(4000),
      });
      if (res.status < 502 || res.status > 504) break;
    } catch {
      res = null;
    }
    if (attempt === 0) await new Promise((r) => setTimeout(r, 1500));
  }
  if (!res) return new Response('The contact could not be fetched right now.', { status: 502 });
  if (!res.ok) return new Response(null, { status: res.status === 404 ? 404 : 502 });
  return new Response(res.body, {
    headers: {
      'Content-Type': res.headers.get('content-type') ?? 'text/vcard; charset=utf-8',
      'Content-Disposition': res.headers.get('content-disposition') ?? 'attachment; filename="contact.vcf"',
      'Cache-Control': 'private, no-cache',
    },
  });
}
