import { describe, expect, it, jest } from '@jest/globals';
import { api } from './api';
import { actionsOf, cardOf, emptyCard, languageOf, makeFirstCard, type FirstCard } from './first-card';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('./upload', () => ({ uploadImage: jest.fn(async () => 'https://files.test/face.jpg'), stillHere: jest.fn(async () => true) }));
jest.mock('./api', () => ({ api: jest.fn() }));

const draft = (over: Partial<FirstCard> = {}): FirstCard => ({ ...emptyCard('#5A1F2E'), fullName: 'سلمى عادل', mobile: '01001234567', apps: { INSTAGRAM: '@salma.adel' }, ...over });

describe('the first card', () => {
  it('is written in the language of the name on it', () => {
    expect(languageOf('سلمى عادل', 'en')).toBe('ar');
    expect(languageOf('Salma Adel', 'ar')).toBe('en');
    expect(languageOf('', 'ar')).toBe('ar');
  });

  it('makes a call and WhatsApp of one number, and leaves out what is wrong', () => {
    expect(actionsOf(draft()).map((a) => a.id)).toEqual(['WHATSAPP', 'CALL', 'INSTAGRAM']);
    expect(actionsOf(draft({ whatsapp: '' })).map((a) => a.id)).toEqual(['CALL', 'INSTAGRAM']);
    expect(actionsOf(draft({ mobile: '12', apps: {} }))).toEqual([]);
  });

  it('keeps its colour and language when it is drawn', () => {
    expect(cardOf(draft(), 'en').theme).toMatchObject({ accent: '#5A1F2E', lang: 'ar' });
  });

  it('carries on after a lost connection, making nothing twice', async () => {
    const calls: string[] = [];
    let lost = true;
    jest.mocked(api as unknown as (path: string, init?: { method?: string; json?: unknown }) => Promise<unknown>).mockImplementation(async (path, init) => {
      const call = `${init?.method ?? 'GET'} ${path}`;
      const type = (init?.json as { config?: { url?: string } } | undefined)?.config?.url;
      if (type && lost) {
        lost = false;
        throw new Error('offline');
      }
      calls.push(call);
      return { id: 'c1', vcardData: {}, theme: {} };
    });
    let kept = draft({ photo: { src: 'data:x', file: { uri: 'file:x', name: 'x', type: 'image/jpeg' } } });
    const told = (d: FirstCard) => void (kept = d);
    await expect(makeFirstCard(kept, 'ar', undefined, told)).rejects.toThrow('offline');
    expect(kept.sent).toEqual({ id: 'c1', actions: 2 });
    expect(kept.photo).toEqual({ src: 'https://files.test/face.jpg' });
    await makeFirstCard(kept, 'ar', undefined, told);
    expect(calls.filter((c) => c === 'POST /cards')).toHaveLength(1);
    expect(calls.filter((c) => c === 'POST /cards/c1/actions')).toHaveLength(3);
  });
});
