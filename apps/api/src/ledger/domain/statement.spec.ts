import { LedgerEntryType } from '@prisma/client';
import { Money } from '../../shared/domain/money';
import { Statement, type StatementEntry } from './statement';

const entry = (id: string, day: number, type: LedgerEntryType, kurus: number): StatementEntry => ({
  id,
  type,
  amount: Money.fromKurus(kurus),
  description: id,
  referenceId: `ref-${id}`,
  createdAt: new Date(Date.UTC(2026, 10, day)),
});

describe('Statement', () => {
  it('lists entries in date order with a running balance', () => {
    const statement = new Statement([
      entry('payment', 5, LedgerEntryType.PAYMENT, -3_000),
      entry('invoice', 1, LedgerEntryType.INVOICE, 10_000),
      entry('return', 7, LedgerEntryType.RETURN_CREDIT, -1_000),
    ]);
    expect(statement.rows.map((r) => r.entryId)).toEqual(['invoice', 'payment', 'return']);
    expect(statement.rows.map((r) => r.balance.toKurus())).toEqual([10_000, 7_000, 6_000]);
  });

  it('shows debits and credits as separate positive columns', () => {
    const [invoice, payment] = new Statement([
      entry('invoice', 1, LedgerEntryType.INVOICE, 10_000),
      entry('payment', 2, LedgerEntryType.PAYMENT, -3_000),
    ]).rows;
    expect([invoice.debit.toKurus(), invoice.credit.toKurus()]).toEqual([10_000, 0]);
    expect([payment.debit.toKurus(), payment.credit.toKurus()]).toEqual([0, 3_000]);
  });

  it('has a closing balance equal to the sum of all amounts (a negative balance is an advance)', () => {
    const statement = new Statement([
      entry('invoice', 1, LedgerEntryType.INVOICE, 5_000),
      entry('payment', 2, LedgerEntryType.PAYMENT, -6_000),
    ]);
    expect(statement.closingBalance.toKurus()).toBe(-1_000);
    expect(statement.totalDebit.toKurus()).toBe(5_000);
    expect(statement.totalCredit.toKurus()).toBe(6_000);
  });

  it('orders entries with the same timestamp by id, so the result is stable', () => {
    const statement = new Statement([
      entry('b', 1, LedgerEntryType.PAYMENT, -100),
      entry('a', 1, LedgerEntryType.INVOICE, 100),
    ]);
    expect(statement.rows.map((r) => r.entryId)).toEqual(['a', 'b']);
  });

  it('has a zero closing balance when there are no entries', () => {
    const statement = new Statement([]);
    expect(statement.rows).toHaveLength(0);
    expect(statement.closingBalance.isZero()).toBe(true);
  });
});
