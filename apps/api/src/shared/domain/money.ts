import { DomainError } from './domain-error';

/**
 * An amount of Turkish lira, stored as an integer number of kuruş
 * (1 TRY = 100 kuruş). Immutable: every operation returns a new Money.
 *
 * Why integers? Floating point cannot represent values like 0.1 exactly,
 * so 0.1 + 0.2 !== 0.3. Counting kuruş as whole numbers avoids rounding
 * errors in balances. See docs/DECISIONS.md.
 *
 * The sign is meaningful: in the ledger a debit (the workshop owes more)
 * is positive and a credit (the workshop owes less) is negative.
 */
export class Money {
  private constructor(private readonly kurus: number) {}

  static readonly ZERO = new Money(0);

  /**
   * The largest amount one database column can hold: money columns are
   * PostgreSQL `integer` (32-bit). Inputs are checked against it so that a
   * too-large amount is refused with a clear error instead of failing in the database.
   */
  static readonly MAX_STORABLE_KURUS = 2_147_483_647;

  /** Creates Money from an integer number of kuruş. */
  static fromKurus(kurus: number): Money {
    if (!Number.isSafeInteger(kurus)) {
      throw new DomainError(
        'INVALID_MONEY',
        `Money must be a whole number of kuruş, got ${kurus}.`,
      );
    }
    // Avoid storing -0, which would make equals() and toString() confusing.
    return new Money(kurus === 0 ? 0 : kurus);
  }

  /** Creates Money from whole lira and kuruş, e.g. fromLira(12, 50) = 12.50 TRY. */
  static fromLira(lira: number, kurus = 0): Money {
    if (!Number.isSafeInteger(lira) || !Number.isSafeInteger(kurus) || kurus < 0 || kurus > 99) {
      throw new DomainError('INVALID_MONEY', 'Lira must be an integer and kuruş between 0 and 99.');
    }
    const sign = lira < 0 ? -1 : 1;
    return Money.fromKurus(lira * 100 + sign * kurus);
  }

  /** Adds up a list of amounts (ZERO for an empty list). */
  static sum(amounts: readonly Money[]): Money {
    return amounts.reduce((total, amount) => total.add(amount), Money.ZERO);
  }

  /** True if the amount fits in one money column of the database. */
  isStorable(): boolean {
    return Math.abs(this.kurus) <= Money.MAX_STORABLE_KURUS;
  }

  toKurus(): number {
    return this.kurus;
  }

  add(other: Money): Money {
    return Money.fromKurus(this.kurus + other.kurus);
  }

  subtract(other: Money): Money {
    return Money.fromKurus(this.kurus - other.kurus);
  }

  /** Multiplies by a whole quantity, e.g. unit price × quantity. */
  multiply(quantity: number): Money {
    if (!Number.isSafeInteger(quantity)) {
      throw new DomainError('INVALID_QUANTITY', `Quantity must be an integer, got ${quantity}.`);
    }
    return Money.fromKurus(this.kurus * quantity);
  }

  negate(): Money {
    return Money.fromKurus(-this.kurus);
  }

  abs(): Money {
    return Money.fromKurus(Math.abs(this.kurus));
  }

  /** The smaller of two amounts (used when allocating a payment to an invoice). */
  static min(a: Money, b: Money): Money {
    return a.kurus <= b.kurus ? a : b;
  }

  isZero(): boolean {
    return this.kurus === 0;
  }

  isPositive(): boolean {
    return this.kurus > 0;
  }

  isNegative(): boolean {
    return this.kurus < 0;
  }

  equals(other: Money): boolean {
    return this.kurus === other.kurus;
  }

  greaterThan(other: Money): boolean {
    return this.kurus > other.kurus;
  }

  greaterThanOrEqual(other: Money): boolean {
    return this.kurus >= other.kurus;
  }

  lessThan(other: Money): boolean {
    return this.kurus < other.kurus;
  }

  lessThanOrEqual(other: Money): boolean {
    return this.kurus <= other.kurus;
  }

  /** Plain text such as "-1234.50", for logs and audit data. */
  toString(): string {
    const sign = this.kurus < 0 ? '-' : '';
    const absolute = Math.abs(this.kurus);
    const lira = Math.floor(absolute / 100);
    const kurus = String(absolute % 100).padStart(2, '0');
    return `${sign}${lira}.${kurus}`;
  }

  /**
   * Turkish display format such as "₺9.430,00" or "-₺1.234,50", the same text
   * the web UI shows (Intl tr-TR currency). Built from the integer digits, so
   * no floating-point rounding can happen.
   */
  format(): string {
    const sign = this.kurus < 0 ? '-' : '';
    const absolute = Math.abs(this.kurus);
    // Insert a dot before every group of three digits counted from the right.
    const lira = String(Math.floor(absolute / 100)).replace(/\B(?=(\d{3})+$)/g, '.');
    const kurus = String(absolute % 100).padStart(2, '0');
    return `${sign}₺${lira},${kurus}`;
  }

  /** JSON output is the integer kuruş value, the same as in the database. */
  toJSON(): number {
    return this.kurus;
  }
}
