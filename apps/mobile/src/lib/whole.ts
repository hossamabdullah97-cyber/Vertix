/**
 * A phone's network code has been seen to hand over a good answer with nothing
 * in it, now and then: what was read was lost, not empty. The API always says
 * something in JSON (or sends no content type at all), so the two are told apart.
 */
export const isLost = (res: { ok: boolean; status: number; headers: { get(name: string): string | null } }, text: string) => res.ok && res.status !== 204 && !text && /json/i.test(res.headers.get('content-type') ?? '');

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
