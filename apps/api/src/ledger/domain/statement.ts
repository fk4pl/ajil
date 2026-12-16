import type { LedgerEntryType } from '@prisma/client';
import { Money } from '../../shared/domain/money';

/** A saved ledger entry, as needed for the statement. */
export interface StatementEntry {
  id: string;
  type: LedgerEntryType;
  amount: Money;
  description: string;
  referenceId: string;
  createdAt: Date;
}

/** One line of the account statement. Debit and credit are both shown as positive numbers. */
export interface StatementRow {
  entryId: string;
  date: Date;
  type: LedgerEntryType;
  description: string;
  referenceId: string;
  debit: Money;
  credit: Money;
  /** Balance after this entry (positive = the workshop owes the supplier). */
  balance: Money;
}

/**
 * The account statement of a workshop: every ledger entry in date order with
 * a running balance. The closing balance is SUM(amount), the same value the
 * credit check uses, because both are derived from the same entries.
 */
export class Statement {
  readonly rows: readonly StatementRow[];

  constructor(entries: readonly StatementEntry[]) {
    const sorted = [...entries].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id),
    );
    let balance = Money.ZERO;
    this.rows = sorted.map((entry) => {
      balance = balance.add(entry.amount);
      return {
        entryId: entry.id,
        date: entry.createdAt,
        type: entry.type,
        description: entry.description,
        referenceId: entry.referenceId,
        debit: entry.amount.isPositive() ? entry.amount : Money.ZERO,
        credit: entry.amount.isNegative() ? entry.amount.abs() : Money.ZERO,
        balance,
      };
    });
  }

  get totalDebit(): Money {
    return Money.sum(this.rows.map((row) => row.debit));
  }

  get totalCredit(): Money {
    return Money.sum(this.rows.map((row) => row.credit));
  }

  /** Balance after the last entry (ZERO for an empty statement). */
  get closingBalance(): Money {
    return this.rows.at(-1)?.balance ?? Money.ZERO;
  }
}
