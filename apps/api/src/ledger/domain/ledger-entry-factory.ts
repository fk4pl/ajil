// Pattern: Factory, see docs/DESIGN.md
//
// The only place that decides the type, sign and reference of a ledger entry.
// Callers always pass a positive amount and say *what happened* (an invoice,
// a payment, ...); the factory turns it into a debit (+) or a credit (−).
// A sign mistake can therefore only happen here, and the unit tests check it.
import { LedgerEntryType, LedgerReferenceType } from '@prisma/client';
import { DomainError } from '../../shared/domain/domain-error';
import { Money } from '../../shared/domain/money';
import type { LedgerEntryDraft } from './ledger-entry-draft';

/** Common input: who, for which workshop, which document, how much (always > 0). */
export interface LedgerEntryInput {
  workshopId: string;
  referenceId: string;
  amount: Money;
  createdById: string;
  description: string;
  createdAt?: Date;
}

/** An already saved entry, as needed to reverse it. */
export interface ReversibleEntry {
  id: string;
  workshopId: string;
  amount: Money;
  description: string;
}

export class LedgerEntryFactory {
  /** Invoice issued: the workshop owes more (debit, +amount). */
  invoice(input: LedgerEntryInput): LedgerEntryDraft {
    return this.build(input, LedgerEntryType.INVOICE, LedgerReferenceType.INVOICE, Sign.DEBIT);
  }

  /** Payment received: the workshop owes less (credit, −amount). */
  payment(input: LedgerEntryInput): LedgerEntryDraft {
    return this.build(input, LedgerEntryType.PAYMENT, LedgerReferenceType.PAYMENT, Sign.CREDIT);
  }

  /** Returned goods received: the workshop owes less (credit, −amount). */
  returnCredit(input: LedgerEntryInput): LedgerEntryDraft {
    return this.build(
      input,
      LedgerEntryType.RETURN_CREDIT,
      LedgerReferenceType.RETURN,
      Sign.CREDIT,
    );
  }

  /**
   * Correction: a new entry with the opposite sign of the original, so that
   * together they add up to zero. The original entry is never changed.
   */
  reversal(
    original: ReversibleEntry,
    input: { createdById: string; reason: string; createdAt?: Date },
  ): LedgerEntryDraft {
    if (original.amount.isZero()) {
      throw new DomainError('INVALID_REVERSAL', 'A zero entry cannot be reversed.');
    }
    return {
      workshopId: original.workshopId,
      type: LedgerEntryType.REVERSAL,
      amount: original.amount.negate(),
      referenceType: LedgerReferenceType.LEDGER_ENTRY,
      referenceId: original.id,
      reversesEntryId: original.id,
      description: `Reversal of "${original.description}": ${input.reason}`,
      createdById: input.createdById,
      createdAt: input.createdAt,
    };
  }

  private build(
    input: LedgerEntryInput,
    type: LedgerEntryType,
    referenceType: LedgerReferenceType,
    sign: Sign,
  ): LedgerEntryDraft {
    if (!input.amount.isPositive()) {
      throw new DomainError(
        'INVALID_LEDGER_AMOUNT',
        `A ${type} entry needs a positive amount, got ${input.amount.toString()}.`,
      );
    }
    return {
      workshopId: input.workshopId,
      type,
      amount: sign === Sign.DEBIT ? input.amount : input.amount.negate(),
      referenceType,
      referenceId: input.referenceId,
      reversesEntryId: null,
      description: input.description,
      createdById: input.createdById,
      createdAt: input.createdAt,
    };
  }
}

enum Sign {
  DEBIT,
  CREDIT,
}
