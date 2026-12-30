import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { begunCard, cardOf, firstActions, firstCard, forgetFirstCard, keepFirstCard, readyCard, type FirstCard } from './first-card';
import { keepTriedCard, triedCard } from './try-card';

const card = (over: Partial<FirstCard> = {}): FirstCard => ({ fullName: 'سلمى عادل', nameAlt: '', title: 'مهندسة', company: '', location: '', avatar: 'data:image/png;base64,AA==', cover: {}, mobile: '01001234567', whatsapp: '', waSame: true, apps: { INSTAGRAM: '@salma.adel' }, accent: '#5A1F2E', ready: false, ...over });

describe('the first card, before there is an account', () => {
  let kept: Map<string, string>;
  let room: number;
  beforeEach(() => {
    kept = new Map();
    room = Infinity;
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (v.length > room) throw new Error('full');
        kept.set(k, v);
      },
      removeItem: (k: string) => kept.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is kept whole, for a day', () => {
    keepFirstCard(card());
    expect(firstCard()).toEqual(card());
    expect(firstCard(Date.now() + 25 * 3600_000)).toBeNull();
    forgetFirstCard();
    expect(firstCard()).toBeNull();
  });

  it('waits for an account only once its steps are done', () => {
    keepFirstCard(card());
    expect(readyCard()).toBeNull();
    keepFirstCard(card({ ready: true }));
    expect(readyCard()?.fullName).toBe('سلمى عادل');
    // Whoever signs in on this browser hours later is not given it; its maker still finds it on /start.
    expect(readyCard(Date.now() + 3 * 3600_000)).toBeNull();
    expect(firstCard(Date.now() + 3 * 3600_000)).not.toBeNull();
  });

  it('keeps the words when the pictures do not fit', () => {
    room = 420;
    keepFirstCard(card({ avatar: `data:image/png;base64,${'A'.repeat(500)}` }));
    expect(firstCard()).toMatchObject({ fullName: 'سلمى عادل', avatar: '', mobile: '01001234567' });
  });

  it('opens with what was tried on the home page, taken over once', () => {
    keepTriedCard({ name: 'Hoda Samir', title: 'Architect', look: 'green' });
    expect(begunCard()).toMatchObject({ fullName: 'Hoda Samir', title: 'Architect', accent: '#1f3d36', cover: {} });
    expect(triedCard()).toBeNull();
    // Tried again there with another name: the newer one, on the card begun here.
    keepFirstCard(card());
    keepTriedCard({ name: 'Mona', title: '', look: 'green' });
    expect(begunCard()).toMatchObject({ fullName: 'Mona', title: 'مهندسة', accent: '#5A1F2E' });
  });

  it('makes a call and WhatsApp of one number, and draws the card in the language of its name', () => {
    expect(firstActions(card()).map((a) => a.id)).toEqual(['WHATSAPP', 'CALL', 'INSTAGRAM']);
    expect(firstActions(card({ waSame: false })).map((a) => a.id)).toEqual(['CALL', 'INSTAGRAM']);
    expect(cardOf(card()).draft.theme).toMatchObject({ lang: 'ar', accent: '#5A1F2E' });
  });
});
