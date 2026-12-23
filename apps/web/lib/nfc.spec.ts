import { describe, expect, it } from 'vitest';
import { chipDevice, sameUrl, scanProblem, urlOnChip } from './nfc';
import en from '../locales/en/nfc.json';
import ar from '../locales/ar/nfc.json';

const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36';
const named = (name: string) => Object.assign(new Error('x'), { name });

describe('where a chip can be read', () => {
  const at = (userAgent: string, w: { isSecureContext?: boolean; NDEFReader?: unknown } = {}, maxTouchPoints = 0) => chipDevice({ isSecureContext: true, ...w }, { userAgent, maxTouchPoints });
  it('tells a phone that can from one that needs Chrome, an iPhone and a computer', () => {
    expect(at(ANDROID, { NDEFReader: class {} })).toBe('ready');
    expect(at(ANDROID)).toBe('android');
    expect(at(ANDROID, { isSecureContext: false })).toBe('insecure');
    expect(at('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('iphone');
    expect(at('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', {}, 5)).toBe('iphone');
    expect(at('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('computer');
  });
});

describe('why it could not start', () => {
  it('has words for each reason, in both languages', () => {
    const reasons = { NotAllowedError: 'permission', NotReadableError: 'off', NotSupportedError: 'none', AbortError: 'failed' } as const;
    for (const [name, problem] of Object.entries(reasons)) {
      expect(scanProblem(named(name))).toBe(problem);
      for (const words of [en, ar]) expect(words.link.problems[problem].title).toBeTruthy();
    }
    expect(scanProblem(undefined)).toBe('failed');
  });
});

describe('what a chip holds', () => {
  const message = (recordType: string, text: string) => ({ records: [{ recordType, data: new DataView(new TextEncoder().encode(text).buffer), encoding: null }] }) as unknown as NDEFMessage;
  it('finds its address among its records', () => {
    expect(urlOnChip(message('url', 'https://a.test/t/04A1'))).toBe('https://a.test/t/04A1');
    expect(urlOnChip(message('text', 'hello'))).toBeNull();
    expect(urlOnChip({ records: [] })).toBeNull();
  });
  it('knows its own address in another spelling', () => {
    expect(sameUrl('https://A.test/t/04a1/', 'https://a.test/t/04A1')).toBe(true);
    expect(sameUrl('https://a.test/t/04A2', 'https://a.test/t/04A1')).toBe(false);
    expect(sameUrl(null, 'https://a.test/t/04A1')).toBe(false);
  });
});
