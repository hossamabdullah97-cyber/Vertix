import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

let readPublic: typeof import('./public-fetch').readPublic;
beforeAll(async () => {
  process.env.PUBLIC_CACHE_DIR = mkdtempSync(path.join(tmpdir(), 'pf-'));
  ({ readPublic } = await import('./public-fetch'));
});
afterEach(() => vi.unstubAllGlobals());

const answer = (status: number, body?: unknown) => vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status }));
const unreachable = () => vi.fn(async () => { throw new TypeError('fetch failed'); });

describe('readPublic', () => {
  it('keeps an answer and stands it in while the API is away', async () => {
    vi.stubGlobal('fetch', answer(200, { name: 'Mona' }));
    expect(await readPublic('/c/mona')).toEqual({ state: 'ok', data: { name: 'Mona' }, stale: false });
    vi.stubGlobal('fetch', unreachable());
    expect(await readPublic('/c/mona')).toEqual({ state: 'ok', data: { name: 'Mona' }, stale: true });
    vi.stubGlobal('fetch', answer(503));
    expect(await readPublic('/c/mona')).toEqual({ state: 'ok', data: { name: 'Mona' }, stale: true });
  });

  it('forgets a card the API says is gone', async () => {
    vi.stubGlobal('fetch', answer(200, { name: 'Gone' }));
    await readPublic('/c/gone');
    vi.stubGlobal('fetch', answer(404));
    expect(await readPublic('/c/gone')).toEqual({ state: 'missing' });
    vi.stubGlobal('fetch', unreachable());
    expect((await readPublic('/c/gone', {}, 3100)).state).toBe('unavailable');
  });

  it('says unavailable, not missing, when the API cannot answer and nothing was kept', async () => {
    const f = unreachable();
    vi.stubGlobal('fetch', f);
    expect(await readPublic('/c/never', {}, 3100)).toEqual({ state: 'unavailable' });
    expect(f.mock.calls.length).toBeGreaterThan(1);
  });

  it('waits out a restart: unreachable first, then the answer', async () => {
    const f = vi.fn().mockRejectedValueOnce(new TypeError('fetch failed')).mockResolvedValueOnce(new Response(JSON.stringify({ name: 'Back' }), { status: 200 }));
    vi.stubGlobal('fetch', f);
    expect(await readPublic('/c/back')).toEqual({ state: 'ok', data: { name: 'Back' }, stale: false });
  });
});
