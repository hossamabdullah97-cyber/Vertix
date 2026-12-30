import type { GoalPeriod } from '@vertex/shared';
import { localMidnight, offsetMs } from '../common/zone';

const DAY = 86_400_000;

/**
 * The week (from Sunday, the first working day in Egypt) or calendar month
 * that `now` falls in, in the workspace's time zone, and how much of it has
 * gone: what "on pace" is measured against.
 */
export function goalWindow(period: GoalPeriod, zone: string, now = new Date()): { from: Date; to: Date; elapsed: number } {
  const local = new Date(now.getTime() + offsetMs(zone, now));
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const d = local.getUTCDate();
  let from: Date;
  let to: Date;
  if (period === 'WEEK') {
    const start = d - local.getUTCDay();
    from = localMidnight(zone, y, m, start);
    to = localMidnight(zone, y, m, start + 7);
  } else {
    from = localMidnight(zone, y, m, 1);
    to = localMidnight(zone, y, m + 1, 1);
  }
  const elapsed = Math.min(1, Math.max(0, (now.getTime() - from.getTime()) / (to.getTime() - from.getTime())));
  return { from, to, elapsed };
}

export const daysLeft = (to: Date, now = new Date()) => Math.max(0, Math.ceil((to.getTime() - now.getTime()) / DAY));
