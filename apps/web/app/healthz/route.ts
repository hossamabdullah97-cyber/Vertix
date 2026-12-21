/**
 * "This server is up", for the API's keep-awake ping
 * (scripts/hostinger/keep-awake.cjs): no page, no call to the API.
 */
export const dynamic = 'force-dynamic';

export function GET() {
  return new Response('ok', { headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
}
