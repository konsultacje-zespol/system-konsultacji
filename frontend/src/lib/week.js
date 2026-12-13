import { formatInTimeZone } from 'date-fns-tz';
import { APP_TIMEZONE } from './dates.js';

// All dates in this file are plain 'YYYY-MM-DD' strings (calendar days, no time).
// We calculate on midnight UTC, because UTC has no daylight saving time,
// so adding one day always means exactly the next calendar day.

function addDays(date, days) {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

export function getCurrentWeekStart(now) {
  // "today" must be the Polish date: at 23:30 UTC on Sunday it is already Monday in Poland
  const today = formatInTimeZone(now, APP_TIMEZONE, 'yyyy-MM-dd');

  const dayOfWeek = new Date(`${today}T00:00:00Z`).getUTCDay();

  if (dayOfWeek === 0) {
    return addDays(today, -6);
  }
  return addDays(today, -(dayOfWeek - 1));
}

// e.g. addWeeks('2026-11-23', 1) → '2026-11-30'; a negative n goes back
export function addWeeks(weekStart, n) {
  return addDays(weekStart, n * 7);
}

export function getWeekDays(weekStart) {
  const days = [];
  for (let i = 0; i < 7; i++) {
    days.push(addDays(weekStart, i));
  }
  return days;
}
