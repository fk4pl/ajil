import { Money } from './money';
import { DomainError } from './domain-error';

describe('Money', () => {
  describe('creation', () => {
    it('creates money from an integer number of kuruş', () => {
      expect(Money.fromKurus(1250).toKurus()).toBe(1250);
    });

    it('creates money from lira and kuruş', () => {
      expect(Money.fromLira(12, 50).toKurus()).toBe(1250);
      expect(Money.fromLira(-12, 50).toKurus()).toBe(-1250);
    });

    it('rejects a fractional kuruş value', () => {
      expect(() => Money.fromKurus(10.5)).toThrow(DomainError);
    });

    it('rejects NaN and Infinity', () => {
      expect(() => Money.fromKurus(Number.NaN)).toThrow(DomainError);
      expect(() => Money.fromKurus(Number.POSITIVE_INFINITY)).toThrow(DomainError);
    });

    it('rejects kuruş outside 0-99 in fromLira', () => {
      expect(() => Money.fromLira(1, 100)).toThrow(DomainError);
      expect(() => Money.fromLira(1, -1)).toThrow(DomainError);
    });
  });

  describe('arithmetic', () => {
    it('adds and subtracts without floating point errors', () => {
      const a = Money.fromKurus(10); // 0.10 TRY
      const b = Money.fromKurus(20); // 0.20 TRY
      expect(a.add(b).equals(Money.fromKurus(30))).toBe(true);
      expect(b.subtract(a).toKurus()).toBe(10);
    });

    it('multiplies by an integer quantity', () => {
      expect(Money.fromKurus(1999).multiply(3).toKurus()).toBe(5997);
    });

    it('rejects multiplying by a fractional quantity', () => {
      expect(() => Money.fromKurus(100).multiply(1.5)).toThrow(DomainError);
    });

    it('negates and takes the absolute value', () => {
      expect(Money.fromKurus(500).negate().toKurus()).toBe(-500);
      expect(Money.fromKurus(-500).abs().toKurus()).toBe(500);
    });

    it('sums a list of amounts and returns zero for an empty list', () => {
      expect(Money.sum([Money.fromKurus(100), Money.fromKurus(-30)]).toKurus()).toBe(70);
      expect(Money.sum([]).isZero()).toBe(true);
    });

    it('returns the smaller of two amounts', () => {
      expect(Money.min(Money.fromKurus(5), Money.fromKurus(3)).toKurus()).toBe(3);
    });
  });

  describe('immutability', () => {
    it('does not change the original object when doing arithmetic', () => {
      const original = Money.fromKurus(100);
      original.add(Money.fromKurus(50));
      expect(original.toKurus()).toBe(100);
    });

    it('treats negative zero as zero', () => {
      expect(Money.fromKurus(0).negate().equals(Money.ZERO)).toBe(true);
      expect(Money.ZERO.negate().toString()).toBe('0.00');
    });
  });

  describe('comparison', () => {
    it('compares amounts', () => {
      const small = Money.fromKurus(100);
      const big = Money.fromKurus(200);
      expect(big.greaterThan(small)).toBe(true);
      expect(small.lessThan(big)).toBe(true);
      expect(small.lessThanOrEqual(Money.fromKurus(100))).toBe(true);
      expect(big.greaterThanOrEqual(big)).toBe(true);
    });

    it('reports the sign', () => {
      expect(Money.fromKurus(1).isPositive()).toBe(true);
      expect(Money.fromKurus(-1).isNegative()).toBe(true);
      expect(Money.ZERO.isZero()).toBe(true);
    });
  });

  describe('storable range', () => {
    it('accepts amounts up to the 32-bit database column limit, in either sign', () => {
      expect(Money.fromKurus(Money.MAX_STORABLE_KURUS).isStorable()).toBe(true);
      expect(Money.fromKurus(-Money.MAX_STORABLE_KURUS).isStorable()).toBe(true);
    });

    it('flags an amount one kuruş above the limit as not storable', () => {
      expect(Money.fromKurus(Money.MAX_STORABLE_KURUS + 1).isStorable()).toBe(false);
    });
  });

  describe('formatting', () => {
    it('formats as lira with two decimals', () => {
      expect(Money.fromKurus(123450).toString()).toBe('1234.50');
      expect(Money.fromKurus(-5).toString()).toBe('-0.05');
    });

    it('formats for display in Turkish style with thousands dots and a decimal comma', () => {
      expect(Money.fromKurus(943000).format()).toBe('₺9.430,00');
      expect(Money.fromKurus(123456789).format()).toBe('₺1.234.567,89');
      expect(Money.fromKurus(99950).format()).toBe('₺999,50');
      expect(Money.fromKurus(-123450).format()).toBe('-₺1.234,50');
      expect(Money.fromKurus(5).format()).toBe('₺0,05');
      expect(Money.ZERO.format()).toBe('₺0,00');
    });

    it('formats the same text as Intl tr-TR currency, which the web UI uses', () => {
      const intl = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' });
      for (const kurus of [0, 5, 99950, 943000, 100000000, -123450]) {
        expect(Money.fromKurus(kurus).format()).toBe(intl.format(kurus / 100));
      }
    });

    it('serialises to JSON as integer kuruş', () => {
      expect(JSON.stringify({ amount: Money.fromKurus(990) })).toBe('{"amount":990}');
    });
  });
});
