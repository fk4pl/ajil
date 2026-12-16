// Pattern: Repository, see docs/DESIGN.md
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const WORKSHOP_LOOKUP = Symbol('WORKSHOP_LOOKUP');

export interface WorkshopSummary {
  id: string;
  name: string;
}

/**
 * The few workshop facts the payments module needs (the workshop list belongs
 * to the credit module, Phase 5). Read-only.
 */
export interface WorkshopLookup {
  findAll(): Promise<WorkshopSummary[]>;
  findById(id: string, tx?: TransactionClient): Promise<WorkshopSummary | null>;
}
