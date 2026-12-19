/**
 * The supplier works in Turkey, so "today" and "N days from now" are counted
 * in Istanbul local time, not in the server's time zone or in UTC. Without
 * this, a server running in UTC would see 01:30 in Istanbul as "yesterday"
 * and the daily reminders would be one day off.
 */
export const BUSINESS_TIME_ZONE = 'Europe/Istanbul';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// 'en-CA' formats dates as YYYY-MM-DD.
const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUSINESS_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The calendar date in Istanbul at the given moment, as "YYYY-MM-DD". */
export function businessDate(at: Date): string {
  return dateFormatter.format(at);
}

/** Whole calendar days from one "YYYY-MM-DD" date to another (negative if `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / MS_PER_DAY);
}
