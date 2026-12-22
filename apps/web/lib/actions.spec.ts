import { describe, expect, it } from 'vitest';
import { actionHref } from './actions';

const wa = (phone: string) => actionHref({ id: 'a', type: 'WHATSAPP', config: { phone } } as never, 'mona');

describe('a WhatsApp button', () => {
  it('opens the chat for a number written the local way, or with 00', () => {
    expect(wa('0100 111 2223')).toBe('https://wa.me/201001112223');
    expect(wa('0020 100 111 2223')).toBe('https://wa.me/201001112223');
  });
  it('leaves a number that has its country code as it is', () => {
    expect(wa('+20 100 111 2223')).toBe('https://wa.me/201001112223');
    expect(wa('+44 7700 900123')).toBe('https://wa.me/447700900123');
  });
});
