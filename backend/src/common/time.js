import { fromZonedTime } from 'date-fns-tz';
import { AppError, ErrorCode } from '../errors.js';

// the whole app uses one business time zone (Polish time).
// local "HH:mm" office-hour times are converted to UTC against this zone.
export const APP_TIMEZONE = 'Europe/Warsaw';

const DAY_MS = 24 * 60 * 60 * 1000;

// a week is Monday 00:00 to the next Monday 00:00 Polish time.
// weekStart is a 'YYYY-MM-DD' Monday; returns { from, to } as UTC Dates (from inclusive, to exclusive).
export function getWeekRange(weekStart) {
  const monday = new Date(weekStart + 'T00:00:00Z');

  // the regex in the schema only checks the shape: javascript would silently turn '2026-02-31' into 3 March
  const isRealDate = !Number.isNaN(monday.getTime()) && monday.toISOString().slice(0, 10) === weekStart;
  if (!isRealDate || monday.getUTCDay() !== 1) {
    throw new AppError(ErrorCode.VALIDATION_FAILED, 'weekStart must be a Monday in the format YYYY-MM-DD');
  }

  // we add 7 days to the calendar date first (in UTC, where every day has 24 h) and only then convert
  // midnight Polish time to UTC. so a week with a clock change is still Monday 00:00 → Monday 00:00.
  const nextMonday = new Date(monday.getTime() + 7 * DAY_MS).toISOString().slice(0, 10);

  return {
    from: fromZonedTime(weekStart + 'T00:00', APP_TIMEZONE),
    to: fromZonedTime(nextMonday + 'T00:00', APP_TIMEZONE),
  };
}
