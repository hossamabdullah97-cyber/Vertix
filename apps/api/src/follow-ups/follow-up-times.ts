import { hourIn } from '../leads/follow-up.service';

const DAY = 86_400_000;
const HOUR = 3_600_000;
/** Messages come at ten in the morning, where the workspace is. */
const AT = 10;

/** Ten in the morning, `days` days after `from`, on the clocks of `zone`. */
export function morningAfter(from: Date, days: number, zone: string): Date {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(from.getTime() + days * DAY));
  const guess = new Date(`${day}T${AT}:00:00Z`);
  // How far the zone's clock is from UTC then; past half a day, it is behind.
  let ahead = hourIn(zone, guess) - AT;
  if (ahead < -11) ahead += 24;
  if (ahead > 12) ahead -= 24;
  return new Date(guess.getTime() - ahead * HOUR);
}

/** When the step after one sent at `now` comes: as planned, but never before the next day. */
export function nextTime(startedAt: Date, days: number, now: Date, zone: string): Date {
  const planned = morningAfter(startedAt, days, zone);
  const soonest = morningAfter(now, 1, zone);
  return planned > soonest ? planned : soonest;
}
