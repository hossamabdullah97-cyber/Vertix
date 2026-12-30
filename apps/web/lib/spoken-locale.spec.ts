import { describe, expect, it } from 'vitest';
import { spokenLocale } from './i18n/config';

describe('the language a browser asks for', () => {
  it('is the first of its own that we have', () => {
    expect(spokenLocale('ar-EG,ar;q=0.9,en-US;q=0.8')).toBe('ar');
    expect(spokenLocale('en-GB,en;q=0.9,ar;q=0.8')).toBe('en');
    expect(spokenLocale('fr-FR,fr;q=0.9,ar;q=0.7,en;q=0.5')).toBe('ar');
  });
  it('is the most wanted, wherever it stands', () => {
    expect(spokenLocale('en;q=0.4, ar;q=0.9')).toBe('ar');
    expect(spokenLocale('ar;q=0, en')).toBe('en');
  });
  it('is nothing when it says nothing we know', () => {
    expect(spokenLocale(null)).toBeUndefined();
    expect(spokenLocale('*')).toBeUndefined();
    expect(spokenLocale('de, fr;q=x')).toBeUndefined();
  });
});
