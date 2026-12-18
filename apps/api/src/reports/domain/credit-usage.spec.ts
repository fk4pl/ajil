import { Money } from '../../shared/domain/money';
import { creditUsage } from './credit-usage';

const tl = (lira: number) => Money.fromLira(lira);
const usage = (limit: number, balance: number, approved = 0) =>
  creditUsage({
    creditLimit: tl(limit),
    ledgerBalance: tl(balance),
    approvedNotDelivered: tl(approved),
  });

describe('Credit usage and the near-limit flag (80%)', () => {
  it('counts approved, not yet delivered orders in the exposure', () => {
    const result = usage(10_000, 5_000, 2_000);
    expect(result.exposure.toKurus()).toBe(tl(7_000).toKurus());
    expect(result.available.toKurus()).toBe(tl(3_000).toKurus());
    expect(result.usagePercent).toBe(70);
    expect(result.nearLimit).toBe(false);
  });

  it('flags a workshop at exactly 80% of its limit', () => {
    expect(usage(10_000, 8_000).nearLimit).toBe(true);
    expect(usage(10_000, 7_999).nearLimit).toBe(false);
  });

  it('flags a workshop over its limit and shows a negative available credit', () => {
    const result = usage(10_000, 12_000);
    expect(result.usagePercent).toBe(120);
    expect(result.available.toKurus()).toBe(tl(-2_000).toKurus());
    expect(result.nearLimit).toBe(true);
  });

  it('does not flag a workshop with an advance (negative balance)', () => {
    const result = usage(10_000, -600);
    expect(result.usagePercent).toBe(0);
    expect(result.nearLimit).toBe(false);
    expect(result.available.toKurus()).toBe(tl(10_600).toKurus());
  });

  it('handles a zero limit without dividing by zero', () => {
    expect(usage(0, 0)).toMatchObject({ usagePercent: 0, nearLimit: false });
    expect(usage(0, 100)).toMatchObject({ usagePercent: 100, nearLimit: true });
  });
});
