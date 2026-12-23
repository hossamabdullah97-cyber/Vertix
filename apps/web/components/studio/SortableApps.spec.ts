import { describe, expect, it } from 'vitest';
import { nearestSlot, shifted } from './SortableApps';

// Two rows of three, 100 apart.
const slots = [0, 1, 2, 3, 4, 5].map((i) => ({ x: (i % 3) * 100, y: Math.floor(i / 3) * 100, w: 80, h: 80 }));

describe('putting apps in order', () => {
  it('finds the place a held tile is over', () => {
    expect(nearestSlot(slots, 40, 40)).toBe(0);
    expect(nearestSlot(slots, 230, 160)).toBe(5);
    expect(nearestSlot(slots, -500, 130)).toBe(3);
  });

  it('makes room for it, forwards and back', () => {
    const over = (from: number, to: number) => [0, 1, 2, 3].map((i) => shifted(i, from, to));
    expect(over(0, 2)).toEqual([2, 0, 1, 3]);
    expect(over(3, 1)).toEqual([0, 2, 3, 1]);
    expect(over(1, 1)).toEqual([0, 1, 2, 3]);
  });
});
