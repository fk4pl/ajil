import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatDate, formatDateTime } from './date.ts';

// Dates are built from local-time parts, so the tests pass in any time zone.

describe('formatDate', () => {
  it('shows a date as DD.MM.YYYY', () => {
    assert.equal(formatDate(new Date(2026, 11, 19, 14, 53)), '19.12.2026');
  });

  it('pads single-digit days and months with a zero', () => {
    assert.equal(formatDate(new Date(2026, 1, 1)), '01.02.2026');
  });

  it('accepts an ISO string from the API', () => {
    const iso = new Date(2026, 6, 4, 10, 0).toISOString();
    assert.equal(formatDate(iso), '04.07.2026');
  });

  it('reads a plain YYYY-MM-DD date as that calendar day in any time zone', () => {
    assert.equal(formatDate('2026-12-19'), '19.12.2026');
  });

  it('returns "-" for an invalid date string', () => {
    assert.equal(formatDate('not a date'), '-');
  });

  it('returns "-" for an empty value', () => {
    assert.equal(formatDate(''), '-');
    assert.equal(formatDate(null), '-');
    assert.equal(formatDate(undefined), '-');
  });
});

describe('formatDateTime', () => {
  it('shows a date-time as DD.MM.YYYY HH:mm', () => {
    assert.equal(formatDateTime(new Date(2026, 11, 19, 14, 53)), '19.12.2026 14:53');
  });

  it('pads hours and minutes with a zero', () => {
    assert.equal(formatDateTime(new Date(2026, 1, 1, 9, 5)), '01.02.2026 09:05');
  });

  it('uses the 24-hour clock and shows midnight as 00:00', () => {
    assert.equal(formatDateTime(new Date(2026, 0, 31, 0, 0)), '31.01.2026 00:00');
    assert.equal(formatDateTime(new Date(2026, 0, 31, 23, 59)), '31.01.2026 23:59');
  });

  it('accepts an ISO string from the API', () => {
    const iso = new Date(2026, 6, 4, 18, 30).toISOString();
    assert.equal(formatDateTime(iso), '04.07.2026 18:30');
  });

  it('returns "-" for an invalid or empty value', () => {
    assert.equal(formatDateTime('not a date'), '-');
    assert.equal(formatDateTime(null), '-');
  });
});
