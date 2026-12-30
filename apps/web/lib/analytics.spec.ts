import { describe, expect, it } from 'vitest';
import { change, dayKey, formatChange, numbersPath, shareOf, startOf } from './analytics';

describe('days', () => {
  it('are calendar days where the reader is, today the last of them', () => {
    const now = new Date(2026, 2, 3, 0, 30);
    expect(dayKey(now)).toBe('2026-03-03');
    const from = startOf(7, now);
    expect([from.getFullYear(), from.getMonth(), from.getDate(), from.getHours()]).toEqual([2026, 1, 25, 0]);
  });

  it('say where that is', () => {
    expect(numbersPath(14, 'Africa/Cairo')).toBe('/analytics/numbers?days=14&tz=Africa%2FCairo');
    expect(numbersPath(14, '')).toBe('/analytics/numbers?days=14');
  });
});

describe('change and formatChange', () => {
  it('has no change without a previous value', () => {
    expect(change(5, 0)).toBeNull();
  });

  it('formats small changes with a decimal and large ones whole', () => {
    expect(formatChange(change(105, 100)!)).toBe('+5.0%');
    expect(formatChange(change(50, 100)!)).toBe('−50%');
  });
});

describe('shareOf', () => {
  it('is zero when there is nothing to divide by', () => {
    expect(shareOf(3, 0)).toBe(0);
    expect(shareOf(1, 4)).toBe(25);
  });
});
