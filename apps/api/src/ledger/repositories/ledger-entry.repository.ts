// Pattern: Repository, see docs/DESIGN.md
// Owner: Phase 2 (ledger).
//
// The ledger is append-only: this interface deliberately has no update or
// delete method, and the database trigger rejects them anyway.
import type { LedgerEntry, Prisma } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const LEDGER_ENTRY_REPOSITORY = Symbol('LEDGER_ENTRY_REPOSITORY');

/** Data for a new entry. Build it with LedgerEntryFactory, never by hand. */
export type NewLedgerEntry = Prisma.LedgerEntryUncheckedCreateInput;

export interface LedgerEntryRepository {
  append(entry: NewLedgerEntry, tx?: TransactionClient): Promise<LedgerEntry>;
  /** Balance = SUM(amount) of all entries of the workshop, in kuruş. */
  balanceOf(workshopId: string, tx?: TransactionClient): Promise<number>;
  findByWorkshop(workshopId: string): Promise<LedgerEntry[]>;
}
