import { describe, expect, it, jest } from '@jest/globals';

jest.mock('./outbox', () => ({ write: jest.fn() }));
import { byTurn, channelOf, inTurn, type FollowUp } from './follow-ups';

const now = Date.parse('2026-12-25T09:00:00Z');
const f = (over: Partial<FollowUp>): FollowUp => ({ leadId: 'a', name: 'Omar', company: null, phone: '01001234567', email: null, photoUrl: null, metAt: null, status: 'ON', reason: null, step: 0, total: 3, nextAt: '2026-12-25T08:00:00Z', message: 'Hi', auto: false, ...over });

describe('staying in touch', () => {
  it('puts those to write to now first, the longest waiting at the top', () => {
    const { due, later } = byTurn([f({ leadId: 'late', nextAt: '2026-12-28T08:00:00Z' }), f({ leadId: 'now' }), f({ leadId: 'old', nextAt: '2026-12-23T08:00:00Z' }), f({ leadId: 'mail', auto: true }), f({ leadId: 'over', status: 'DONE', nextAt: null })], now);
    expect(due.map((x) => x.leadId)).toEqual(['old', 'now']);
    expect(later.map((x) => x.leadId)).toEqual(['mail', 'late']);
  });
  it('writes on WhatsApp where there is a number that has it, else by email', () => {
    expect(channelOf(f({}))).toBe('WHATSAPP');
    expect(channelOf(f({ phone: '123', email: 'a@b.co' }))).toBe('EMAIL');
    expect(channelOf(f({ phone: null }))).toBeNull();
  });
  it('keeps the messages one after another as their days are moved', () => {
    const steps = [1, 3, 7].map((days) => ({ days, body: 'x' }));
    const days = (at: number, to: number) => inTurn(steps, at, to).map((s) => s.days);
    expect(days(0, 2)).toEqual([2, 3, 7]);
    expect(days(0, 8)).toEqual([8, 9, 10]);
    expect(days(2, 1)).toEqual([1, 2, 3]);
    expect(days(1, 200)).toEqual([1, 89, 90]);
    expect(steps.map((s) => s.days)).toEqual([1, 3, 7]);
  });
});
