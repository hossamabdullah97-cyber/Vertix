import { describe, expect, it } from '@jest/globals';
import { isLost, reached, whole } from './whole';

const answer = (text: string, type: string | null = 'application/json; charset=utf-8', status = 200) => ({ ok: status < 400, status, headers: { get: () => type }, text: async () => text }) as unknown as Response;
const now = async () => undefined;

describe('an answer that arrived empty', () => {
  it('is lost when it was said to be JSON, and only then', () => {
    expect(isLost(answer(''), '')).toBe(true);
    expect(isLost(answer('[]'), '[]')).toBe(false);
    // Nothing to say has no content type; a refusal is read as one.
    expect(isLost(answer('', null), '')).toBe(false);
    expect(isLost(answer('', undefined, 204), '')).toBe(false);
    expect(isLost(answer('', undefined, 500), '')).toBe(false);
  });

  it('is asked for again, and the words that come are used', async () => {
    const left = ['', '[1]'];
    const got = await whole(answer(''), async () => answer(left.shift()!), now);
    expect(got?.text).toBe('[1]');
    expect(left).toHaveLength(0);
  });

  it('stays lost after three tries, rather than passing for "none"', async () => {
    let asked = 0;
    expect(await whole(answer(''), async () => (asked++, answer('')), now)).toBeNull();
    expect(asked).toBe(2);
  });

  it('never repeats a change', async () => {
    expect((await whole(answer('')))?.text).toBe('');
  });
});

describe('an answer that was not the API’s', () => {
  const page = () => answer('<!DOCTYPE html>', 'text/html', 403);

  it('is sent again, a change too, as the API was never asked', async () => {
    const left = [page(), page(), answer('{"ok":true}')];
    expect(await (await reached(async () => left.shift()!, now))!.text()).toBe('{"ok":true}');
  });

  it('is no connection when it stays so, rather than a refusal', async () => {
    let sent = 0;
    expect(await reached(async () => (sent++, page()), now)).toBeNull();
    expect(sent).toBe(3);
  });

  it('leaves the API’s own refusal as it is', async () => {
    let sent = 0;
    expect((await reached(async () => (sent++, answer('{"message":"Forbidden"}', undefined, 403)), now))!.status).toBe(403);
    expect(sent).toBe(1);
  });
});
