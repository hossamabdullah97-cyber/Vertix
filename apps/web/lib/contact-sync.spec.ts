import { describe, expect, it } from 'vitest';
import type { CardAction } from './client';
import { contactAfter, sameNumber } from './contact-sync';
import { kindByKey } from './link-kinds';

const act = (id: string, type: string, config: Record<string, unknown>, isActive = true) => ({ id, type, config, isActive, order: 0 }) as unknown as CardAction;

describe('numbers', () => {
  it('are the same however they are written', () => {
    expect(sameNumber('0100 111 2223', '+20 100 111 2223')).toBe(true);
    expect(sameNumber('00201001112223', '01001112223')).toBe(true);
    expect(sameNumber('01001112223', '01001112224')).toBe(false);
    expect(sameNumber('', '')).toBe(false);
  });
});

describe('one button changed on its own', () => {
  const call = act('c', 'CALL', { phone: '01001112223' });
  const wa = act('w', 'WHATSAPP', { phone: '01001112223' });
  it('takes the saved number with it when it was its own', () => {
    expect(contactAfter({ phone: '+201001112223' }, [call], call, kindByKey('CALL')!, { phone: '01222233344' })).toEqual({ phone: '01222233344' });
    expect(contactAfter({ phone: '0223334444' }, [call], call, kindByKey('CALL')!, { phone: '01222233344' })).toEqual({});
    // The Call button still has the saved number.
    expect(contactAfter({ phone: '01001112223' }, [call, wa], wa, kindByKey('WHATSAPP')!, { phone: '01222233344' })).toEqual({});
  });
  it('fills an empty contact, and leaves a full one alone for a new button', () => {
    expect(contactAfter({}, [], undefined, kindByKey('EMAIL')!, { email: 'a@b.co' })).toEqual({ email: 'a@b.co' });
    expect(contactAfter({ email: 'x@y.co' }, [], undefined, kindByKey('EMAIL')!, { email: 'a@b.co' })).toEqual({});
  });
});
