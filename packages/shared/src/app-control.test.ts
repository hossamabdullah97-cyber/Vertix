import { describe, expect, it } from 'vitest';
import { appControlSchema, appOpenSchema, appPlatformOf, appWords, mustUpdate } from './index';

describe('the phone app’s rules', () => {
  it('asks for an update only from versions made before the limit', () => {
    const rules = { minUpdateAt: '2026-12-29T09:00:00.000Z' };
    expect(mustUpdate(rules, '2026-12-28T00:00:00.000Z')).toBe(true);
    expect(mustUpdate(rules, '2026-12-29T09:00:00.000Z')).toBe(false);
    expect(mustUpdate(rules, null)).toBe(false);
    expect(mustUpdate({ minUpdateAt: null }, '2020-01-01T00:00:00.000Z')).toBe(false);
  });

  it('reads in the app’s language, or the one there is', () => {
    expect(appWords({ en: 'Hi', ar: 'أهلًا' }, 'ar')).toBe('أهلًا');
    expect(appWords({ en: 'Hi', ar: '' }, 'ar')).toBe('Hi');
  });

  it('knows its own user agents', () => {
    expect(appPlatformOf('VertexConnectApp/1.0 (Linux; Android 34; Mobile)')).toBe('android');
    expect(appPlatformOf('VertexConnectApp/1.0 (iPhone; iOS 18.1; Mobile)')).toBe('ios');
    expect(appPlatformOf('Mozilla/5.0 (Linux; Android 14) Chrome/129 Mobile')).toBeNull();
  });

  it('takes words in one language at least, and only web addresses', () => {
    expect(appControlSchema.safeParse({ maintenance: { en: '', ar: '' } }).success).toBe(false);
    expect(appControlSchema.safeParse({ maintenance: null, link: null, minUpdateAt: null }).success).toBe(true);
    expect(appControlSchema.safeParse({ link: 'javascript:alert(1)' }).success).toBe(false);
    expect(appControlSchema.parse({ notice: { ar: 'جديد' } }).notice).toEqual({ en: '', ar: 'جديد', url: null });
    expect(appOpenSchema.safeParse({ id: 'x', platform: 'android' }).success).toBe(false);
  });
});
