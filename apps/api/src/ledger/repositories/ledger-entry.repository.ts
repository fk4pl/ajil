// Pattern: Repository, see docs/DESIGN.md
// Owner: Phase 2 (ledger).
//
// The ledger is append-only: this interface deliberately has no update or
// delete method, and the database trigger rejects them anyway.
import type { LedgerEntry } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import type { LedgerEntryDraft } from '../domain/ledger-entry-draft';

export const LEDGER_ENTRY_REPOSITORY = Symbol('LEDGER_ENTRY_REPOSITORY');

export interface LedgerEntryRepository {
  /** Saves a new entry. Build the draft with LedgerEntryFactory, never by hand. */
  append(entry: LedgerEntryDraft, tx?: TransactionClient): Promise<LedgerEntry>;
  /** Balance = SUM(amount) of all entries of the workshop, in kuruş. */
  balanceOf(workshopId: string, tx?: TransactionClient): Promise<number>;
  findByWorkshop(workshopId: string): Promise<LedgerEntry[]>;
}
