/** Calendar days as people in a place live them. */

/** Whether a time zone name is one this server knows. */
export function validZone(zone: string | undefined): zone is string {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** How far `zone` is ahead of UTC at `at`, in ms. */
export function offsetMs(zone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')) - (at.getTime() - at.getMilliseconds());
}

/** The instant a local calendar day starts in `zone`. A day before the 1st or after the last rolls over. */
export function localMidnight(zone: string, y: number, m: number, d: number): Date {
  const guess = Date.UTC(y, m, d);
  // Twice, so a day on which the clocks change still lands on its own midnight.
  const first = guess - offsetMs(zone, new Date(guess));
  return new Date(guess - offsetMs(zone, new Date(first)));
}

/** The year, month (from 0) and day it is in `zone` at `at`. */
export function dateIn(zone: string, at: Date): { y: number; m: number; d: number } {
  const local = new Date(at.getTime() + offsetMs(zone, at));
  return { y: local.getUTCFullYear(), m: local.getUTCMonth(), d: local.getUTCDate() };
}

/** The last `days` calendar days in `zone`, today the last of them: when they start, when as many before them did, and their names. */
export function lastDays(zone: string, days: number, now = new Date()): { from: Date; before: Date; keys: string[] } {
  const { y, m, d } = dateIn(zone, now);
  return {
    from: localMidnight(zone, y, m, d - days + 1),
    before: localMidnight(zone, y, m, d - 2 * days + 1),
    keys: Array.from({ length: days }, (_, i) => new Date(Date.UTC(y, m, d - days + 1 + i)).toISOString().slice(0, 10)),
  };
}
