import { describe, expect, it } from 'vitest';
import { waitingSpan } from './crm';

const t = (key: string, o?: Record<string, unknown>) => (o ? `${key}:${o.count}` : key);

describe('how long a lead has waited', () => {
  it('a lead from minutes ago has waited less than an hour, not an hour', () => {
    expect(waitingSpan(0, t)).toBe('waiting.underHour');
  });

  it('counts hours, then days', () => {
    expect(waitingSpan(1, t)).toBe('waiting.hours:1');
    expect(waitingSpan(23, t)).toBe('waiting.hours:23');
    expect(waitingSpan(49, t)).toBe('waiting.days:2');
  });
});
