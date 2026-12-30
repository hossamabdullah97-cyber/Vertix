import { describe, expect, it } from 'vitest';
import type { CompanyReport } from '@vertex/shared';
import { against, elapsed, isEmptyReport, pace, perPound, pounds, readCost, reportPath, roughly, span, todosOf, tooFew } from './company-report';

const period = { leads: 0, won: 0, value: 0, lost: 0, replyHours: null, timed: 0 };
const report = (over: Partial<CompanyReport> = {}): CompanyReport => ({
  days: 30,
  zone: 'Africa/Cairo',
  from: '2026-12-01',
  to: '2026-12-30',
  todo: { waiting: { count: 0, top: null, occasion: null }, quiet: { count: 0, value: 0 }, returned: { count: 0 }, unexplained: { count: 0 }, unvalued: { count: 0 } },
  now: period,
  before: period,
  imported: 0,
  members: [],
  sources: [],
  occasion: null,
  lost: [],
  forecast: { open: { count: 0, value: 0, unvalued: 0 }, year: { won: 0, closed: 0 }, expected: null },
  ...over,
});
const expo = { id: 'o', name: 'Expo', startsOn: '2026-12-01', endsOn: '2026-12-03', cost: null, leads: 4, won: { count: 0, value: 0 }, open: { count: 0, value: 0 } };

describe('the company report', () => {
  it('puts people before paperwork, three at most', () => {
    const todo = { waiting: { count: 2, top: null, occasion: null }, quiet: { count: 1, value: 5 }, returned: { count: 0 }, unexplained: { count: 3 }, unvalued: { count: 9 } };
    expect(todosOf(report({ todo, occasion: expo }))).toEqual(['waiting', 'quiet', 'cost']);
    expect(todosOf(report({ occasion: { ...expo, cost: 0 } }))).toEqual([]);
    expect(todosOf(report({ occasion: { ...expo, leads: 0 } }))).toEqual([]);
  });

  it('knows when there is nothing to report yet', () => {
    expect(isEmptyReport(report())).toBe(true);
    expect(isEmptyReport(report({ imported: 3 }))).toBe(false);
    expect(isEmptyReport(report({ now: { ...period, leads: 1 } }))).toBe(false);
  });

  it('gives a percentage only over enough to be one', () => {
    expect(against(64, 54)).toBe('\u2066+19%\u2069');
    expect(against(3, 1)).toBeNull();
    expect(against(5, 0)).toBeNull();
    expect(against(412_000, 376_000, 8 * 4)).toBe('\u2066+9.6%\u2069');
  });

  it('says how long in words, and never rounds a wait up', () => {
    expect(span(0.75, 'en')).toBe('45 minutes');
    expect(span(0, 'en')).toBe('1 minute');
    expect(span(2, 'ar')).toBe('ساعتان');
    expect(span(26, 'en')).toBe('26 hours');
    expect(span(72, 'en')).toBe('3 days');
    const now = Date.parse('2026-12-30T12:00:00Z');
    expect(elapsed('2026-12-27T18:00:00Z', 'en', now)).toBe('2 days');
    expect(elapsed('2026-12-30T09:10:00Z', 'en', now)).toBe('2 hours');
  });

  it('calls an answer slower or faster only when it plainly is', () => {
    expect(pace(3, 2)).toBe('slower');
    expect(pace(2, 5)).toBe('faster');
    expect(pace(2.1, 2)).toBeNull();
    expect(pace(null, 2)).toBeNull();
  });

  it('works money out as people say it', () => {
    expect(perPound(165_000, 45_000)).toBe(3.7);
    expect(perPound(10_000, 45_000)).toBe(0.22);
    expect(perPound(10, 0)).toBeNull();
    expect(roughly(243_816)).toBe(240_000);
    expect(roughly(7)).toBe(7);
    // One full stop at the end of a sentence, not two.
    expect(`${pounds(45_000, 'ar')}.`).toMatch(/ج\.م\u200f?\.$/);
  });

  it('reads a cost as it is typed', () => {
    expect(readCost('45,000')).toBe(45_000);
    expect(readCost(' ٤٥٠٠٠ ')).toBe(45_000);
    expect(readCost('')).toBeNull();
    expect(readCost('about 5')).toBeUndefined();
    expect(readCost('99999999999')).toBeUndefined();
  });

  it('warns of sources with too few leads', () => {
    const s = (source: 'chip' | 'qr' | 'team', leads: number) => ({ source, leads, won: 0, value: 0 });
    expect(tooFew(report({ sources: [s('chip', 24), s('qr', 6), s('team', 0)] }))).toEqual(['qr']);
    expect(tooFew(report({ sources: [s('chip', 2), s('qr', 6)] }))).toBe('all');
    expect(tooFew(report({ sources: [s('chip', 24)] }))).toEqual([]);
  });

  it('asks for the days where the reader is', () => {
    expect(reportPath(90, 'Africa/Cairo')).toBe('/reports/company?days=90&tz=Africa%2FCairo');
  });
});
