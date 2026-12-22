import { beforeEach, describe, expect, it } from 'vitest';
import { forgetTriedCard, keepTriedCard, triedCard } from './try-card';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
});

describe('the card tried on the home page', () => {
  it('is there for the sign-up that follows, and gone once used', () => {
    keepTriedCard({ name: ' منى عادل ', title: 'مديرة المبيعات', look: 'swiss-green' });
    expect(triedCard()).toEqual({ name: 'منى عادل', title: 'مديرة المبيعات', look: 'swiss-green' });
    forgetTriedCard();
    expect(triedCard()).toBeNull();
  });

  it('is not kept when nothing was typed or chosen, nor for longer than a day', () => {
    keepTriedCard({ name: '', title: ' ', look: 'swiss-blue' });
    expect(store.size).toBe(0);
    keepTriedCard({ name: 'Mona', title: '', look: 'swiss-blue' });
    expect(triedCard(Date.now() + 25 * 3600_000)).toBeNull();
  });

  it('falls back to a look that exists, and survives anything else in its place', () => {
    keepTriedCard({ name: 'Mona', title: '', look: 'gone' });
    expect(triedCard()?.look).toBe('swiss-blue');
    store.set('vertex_tried_card', '{broken');
    expect(triedCard()).toBeNull();
  });
});
