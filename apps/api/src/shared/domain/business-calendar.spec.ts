import { businessDate, daysBetween } from './business-calendar';

describe('Business calendar (Europe/Istanbul)', () => {
  it('returns the Istanbul date, which is already the next day late in the UTC evening', () => {
    // 22:30 UTC = 01:30 the next morning in Istanbul (UTC+3).
    expect(businessDate(new Date('2026-12-17T22:30:00Z'))).toBe('2026-12-18');
    expect(businessDate(new Date('2026-12-17T20:59:59Z'))).toBe('2026-12-17');
  });

  it('counts whole calendar days between two dates', () => {
    expect(daysBetween('2026-12-18', '2026-12-21')).toBe(3);
    expect(daysBetween('2026-12-18', '2026-12-18')).toBe(0);
    expect(daysBetween('2026-12-18', '2026-12-15')).toBe(-3);
  });

  it('counts across a month and a year boundary', () => {
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
  });
});
