import { describe, expect, it } from '@jest/globals';
import en from './en.json';
import ar from './ar.json';

type Words = { [k: string]: string | Words };
/** Every key, with the count forms (which differ between the two languages) as one. */
const keys = (w: Words, at = ''): string[] => Object.entries(w).flatMap(([k, v]) => (typeof v === 'string' ? [(at + k).replace(/_(zero|one|two|few|many|other)$/, '')] : keys(v, `${at}${k}.`)));
const holes = (s: string) => (s.match(/{{\w+}}/g) ?? []).sort().join();
const at = (w: Words, path: string) => path.split('.').reduce<string | Words | undefined>((v, k) => (typeof v === 'object' ? v[k] : undefined), w);

describe('the app’s words', () => {
  it('are there in both languages', () => {
    expect([...new Set(keys(ar as Words))].sort()).toEqual([...new Set(keys(en as Words))].sort());
  });
  it('leave the same blanks to fill', () => {
    const differ = keys(en as Words).filter((k) => {
      const [a, b] = [at(en as Words, k), at(ar as Words, k)];
      return typeof a === 'string' && typeof b === 'string' && holes(a) !== holes(b);
    });
    expect(differ).toEqual([]);
  });
});
