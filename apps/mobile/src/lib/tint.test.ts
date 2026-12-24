import { describe, expect, it } from '@jest/globals';
import { ground, whiteOn } from './tint';

describe('ground', () => {
  it('keeps a colour white can be read on', () => expect(ground('#1557e6', '#000000')).toBe('#1557e6'));
  it('deepens a light one until it can', () => {
    for (const light of ['#ffc42e', '#ffffff', '#7ef0c0', '#f7a8d8']) expect(whiteOn(ground(light, '#000000'))).toBeGreaterThanOrEqual(4.5);
  });
  it('falls back when it is not a colour', () => expect(ground('red', '#1557e6')).toBe('#1557e6'));
});
