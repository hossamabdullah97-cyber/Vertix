import { lastDays, validZone } from './zone';

describe('the last days, where the reader is', () => {
  it('end today there, and begin at midnight there', () => {
    // Half past midnight on 3 March in Cairo is still 2 March in London.
    const w = lastDays('Africa/Cairo', 7, new Date('2026-03-02T22:30:00Z'));
    expect(w.keys).toEqual(['2026-02-25', '2026-02-26', '2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02', '2026-03-03']);
    expect(w.from.toISOString()).toBe('2026-02-24T22:00:00.000Z');
    expect(w.before.toISOString()).toBe('2026-02-17T22:00:00.000Z');
  });

  it('cross a change of clocks: summer time in Egypt starts on the last Friday of April', () => {
    const w = lastDays('Africa/Cairo', 3, new Date('2026-04-25T12:00:00Z'));
    expect(w.keys).toEqual(['2026-04-23', '2026-04-24', '2026-04-25']);
    expect(w.from.toISOString()).toBe('2026-04-22T22:00:00.000Z');
  });

  it('knows a zone from a made-up name', () => {
    expect(validZone('Asia/Riyadh')).toBe(true);
    expect(validZone('Nowhere/Land')).toBe(false);
    expect(validZone(undefined)).toBe(false);
  });
});
