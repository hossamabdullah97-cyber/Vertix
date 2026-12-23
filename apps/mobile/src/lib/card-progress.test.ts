import { describe, expect, it } from '@jest/globals';
import { progressOf } from './card-progress';

const action = (type: string, config: Record<string, unknown>) => ({ id: type, type, order: 0, isActive: true, config });
const full = {
  isPublished: true,
  vcardData: { fullName: 'Salma', avatar: 'a.jpg', title: 'Sales', coverImage: 'c.jpg' },
  sections: [{ id: 's', type: 'BIO', order: 0, isVisible: true, content: { body: 'Hello' } }],
  actions: [action('CALL', { phone: '+201005550142' }), action('WHATSAPP', { phone: '+201005550142' })],
};

describe('how much of a card is there', () => {
  it('is all of it, with nothing next', () => {
    expect(progressOf(full)).toEqual({ percent: 100, next: null });
  });
  it('names what matters most to a visitor first', () => {
    expect(progressOf({ ...full, vcardData: { fullName: 'Salma' } }).next).toBe('photo');
    expect(progressOf({ ...full, sections: [] }).next).toBe('about');
    expect(progressOf({ ...full, isPublished: false })).toEqual({ percent: 86, next: 'publish' });
  });
  it('does not count a way to be reached that was left empty', () => {
    expect(progressOf({ ...full, actions: [action('CALL', { phone: '+201005550142' }), action('WHATSAPP', {})] }).next).toBe('ways');
  });
});
