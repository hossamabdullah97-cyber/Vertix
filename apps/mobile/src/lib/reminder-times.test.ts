import { describe, expect, it } from '@jest/globals';
import { nextReminders } from './reminder-times';

const now = Date.parse('2026-12-24T12:00:00Z');
const task = (title: string, dueDate: string | null, completed = false) => ({ title, dueDate, completed, leadId: null, lead: null });
const turn = (name: string, nextAt: string | null, auto = false) => ({ leadId: name, name, status: 'ON' as const, nextAt, auto });

describe('what the phone brings up by itself', () => {
  it('is what is ahead and still to do, the soonest first', () => {
    const list = nextReminders(
      [task('call', '2026-12-25T08:00:00Z'), task('done', '2026-12-25T08:00:00Z', true), task('past', '2026-12-24T08:00:00Z'), task('whenever', null), task('next year', '2027-03-01T08:00:00Z')],
      [turn('Omar', '2026-12-24T14:00:00Z'), turn('by itself', '2026-12-24T14:00:00Z', true), turn('over', null)],
      now,
    );
    expect(list.map((r) => r.name ?? r.title)).toEqual(['Omar', 'call']);
  });
  it('is in the morning for a day without an hour', () => {
    expect(nextReminders([task('day', '2026-12-25T00:00:00.000Z')], [], now)[0]!.at.toISOString()).toBe('2026-12-25T07:00:00.000Z');
  });
  it('is no more than a phone keeps', () => {
    expect(nextReminders(Array.from({ length: 90 }, (_, i) => task(String(i), new Date(now + (i + 1) * 60_000).toISOString())), [], now)).toHaveLength(50);
  });
});
