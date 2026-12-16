import type { LedgerEntryType, LedgerReferenceType } from '@prisma/client';
import type { Money } from '../../shared/domain/money';

/**
 * A ledger entry that is ready to be appended but not saved yet.
 * Create it only with LedgerEntryFactory, which sets the correct sign.
 */
export interface LedgerEntryDraft {
  readonly workshopId: string;
  readonly type: LedgerEntryType;
  /** Signed: a debit (the workshop owes more) is positive, a credit negative. */
  readonly amount: Money;
  readonly referenceType: LedgerReferenceType;
  readonly referenceId: string;
  readonly reversesEntryId: string | null;
  readonly description: string;
  readonly createdById: string;
  /** Business date of the entry (e.g. the delivery date). Defaults to "now" in the database. */
  readonly createdAt?: Date;
}
