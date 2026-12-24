import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';

/**
 * The phone's engine as it is: Intl with only what Hermes has. Everything the
 * app says about time and number must come out the same as in a browser.
 */
const whole = { PluralRules: Intl.PluralRules, RelativeTimeFormat: Intl.RelativeTimeFormat, ListFormat: Intl.ListFormat, Locale: Intl.Locale };
const intl = Intl as unknown as Record<string, unknown>;

/** What the app says, in both languages. */
function said() {
  const out: string[] = [];
  for (const tag of ['ar-EG-u-nu-latn', 'en-GB', 'ar', 'en']) {
    const plural = new Intl.PluralRules(tag);
    for (const n of [0, 1, 2, 3, 7, 10, 11, 25, 99, 100, 101, 103, 1000]) out.push(plural.select(n));
    for (const style of ['short', 'long'] as const)
      for (const unit of ['second', 'minute', 'hour', 'day', 'month', 'year'] as const)
        for (const n of [-1, -2, -3, -11, -30, 0, 1, 2, 5]) out.push(new Intl.RelativeTimeFormat(tag, { numeric: 'auto', style }).format(n, unit));
    out.push(new Intl.ListFormat(tag, { type: 'conjunction' }).format(['أ', 'ب', 'ج']));
  }
  return out;
}

describe('the phone’s engine', () => {
  const browser = said();
  beforeAll(() => {
    for (const k of ['PluralRules', 'RelativeTimeFormat', 'ListFormat', 'Locale']) delete intl[k];
  });
  afterAll(() => void Object.assign(intl, whole));

  it('has nothing of them by itself', () => expect(() => new Intl.RelativeTimeFormat('ar')).toThrow());

  it('says the same as a browser once they are added', () => {
    jest.isolateModules(() => require('./engine'));
    const phone = said();
    const differ = browser.map((b, i) => [b, phone[i]]).filter(([a, b]) => a !== b);
    expect(differ).toEqual([]);
  });
});
