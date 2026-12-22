import { describe, expect, it } from 'vitest';
import { spacedPhone } from './phone-display';

describe('spacedPhone', () => {
  it('spaces an Egyptian mobile, with its code or without', () => {
    expect(spacedPhone('+201001112223')).toBe('+20 100 111 2223');
    expect(spacedPhone('00201201112223')).toBe('+20 120 111 2223');
    expect(spacedPhone('01001112223')).toBe('0100 111 2223');
  });
  it('leaves anything else as its owner wrote it', () => {
    for (const s of ['+20 100 111 2223', '+971501234567', '0223456789', 'mona@nile.example', '']) expect(spacedPhone(s)).toBe(s);
  });
});
