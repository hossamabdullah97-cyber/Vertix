/**
 * A phone's network code has been seen to hand over a good answer with nothing
 * in it, now and then: what was read was lost, not empty. The API always says
 * something in JSON (or sends no content type at all), so the two are told apart.
 */
export const isLost = (res: { ok: boolean; status: number; headers: { get(name: string): string | null } }, text: string) => res.ok && res.status !== 204 && !text && /json/i.test(res.headers.get('content-type') ?? '');

/**
 * What stands before the API (the host's network) answered in its place: a
 * page to check a browser with, which an app cannot be. The API was never
 * asked, and speaks only JSON; asked again it usually gets through.
 */
export const isTurnedAway = (res: { status: number; headers: { get(name: string): string | null } }) => res.status === 403 && /text\/html/i.test(res.headers.get('content-type') ?? '');

const TRIES = 3;

/** An answer with its words. One that was lost is asked for again when `again` is given (a read, never a change); null when it stays lost. */
export async function whole(res: Response, again?: () => Promise<Response>, wait = (ms: number) => new Promise((r) => setTimeout(r, ms))): Promise<{ res: Response; text: string } | null> {
  for (let n = 1; ; n += 1) {
    const text = await res.text().catch((e) => (again ? null : Promise.reject(e)));
    if (text !== null && !(again && isLost(res, text))) return { res, text };
    if (!again || n >= TRIES) return null;
    await wait(250 * n);
    res = await again();
  }
}

/** Sends until the API itself answers: what was turned away before it was never asked, so a change too can be sent again. Null when it is not reached. */
export async function reached(send: () => Promise<Response>, wait = (ms: number) => new Promise((r) => setTimeout(r, ms))): Promise<Response | null> {
  for (let n = 1; ; n += 1) {
    const res = await send();
    if (!isTurnedAway(res)) return res;
    if (n >= TRIES) return null;
    await wait(400 * n);
  }
}
