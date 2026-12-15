// Pattern: Repository, see docs/DESIGN.md
// Owner: Phase 1 (credit rules) / Phase 5 (policy versioning).
import type { CreditPolicy } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const CREDIT_POLICY_REPOSITORY = Symbol('CREDIT_POLICY_REPOSITORY');

export interface CreditPolicyRepository {
  /** The policy in force at the given moment (highest version with effectiveFrom <= at). */
  findActive(at: Date, tx?: TransactionClient): Promise<CreditPolicy | null>;
  findAll(): Promise<CreditPolicy[]>;
}
