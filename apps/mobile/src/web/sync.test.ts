import { expect, test } from '@jest/globals';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { lookOf, DESIGNS, dress } from './look';
import { configFor, detectLink, LINK_KINDS } from './link-kinds';
import { signatureData } from './signature';

test('the rules and words copied from the website are the website’s', () => {
  expect(() => execFileSync('node', [join(__dirname, '../../scripts/sync-web.mjs'), '--check'], { stdio: 'pipe' })).not.toThrow();
});

test('the copies work here', () => {
  const to = dress(lookOf(null), '', DESIGNS[0]!, true);
  expect(to.coverImage).toMatch(/^https?:\/\/.+\/covers\/home\.jpg$/);
  const insta = LINK_KINDS.find((k) => k.key === 'INSTAGRAM')!;
  expect(configFor(insta, '@mona')).toEqual({ url: 'https://instagram.com/mona' });
  expect(detectLink('https://www.instagram.com/mona')).toMatchObject({ kind: { key: 'INSTAGRAM' } });
  expect(typeof signatureData).toBe('function');
});
