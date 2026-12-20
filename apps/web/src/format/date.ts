/**
 * Shared date formatting for the whole web UI.
 *
 * Every page shows dates as day.month.year (19.12.2026), and date-times as
 * 19.12.2026 14:53 (24-hour clock). The string is built by hand instead of with
 * toLocaleString(), so the result is the same in every browser and language.
 * Values are shown in the user's local time zone.
 */

const EMPTY = '-';

// A plain calendar date such as "2026-12-19" (the dashboard's business date).
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

function toValidDate(value: string | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string') {
    // new Date("2026-12-19") would read it as UTC midnight, which is the day before
    // in time zones west of UTC; read it as a local calendar date instead.
    const parts = DATE_ONLY.exec(value);
    if (parts) value = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function twoDigits(n: number): string {
  return String(n).padStart(2, '0');
}

/** 19.12.2026; returns "-" for an empty or invalid value. */
export function formatDate(value: string | Date | null | undefined): string {
  const date = toValidDate(value);
  if (!date) return EMPTY;
  const day = twoDigits(date.getDate());
  const month = twoDigits(date.getMonth() + 1); // getMonth() is 0-based
  return `${day}.${month}.${date.getFullYear()}`;
}

/** 19.12.2026 14:53; returns "-" for an empty or invalid value. */
export function formatDateTime(value: string | Date | null | undefined): string {
  const date = toValidDate(value);
  if (!date) return EMPTY;
  return `${formatDate(date)} ${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
}
