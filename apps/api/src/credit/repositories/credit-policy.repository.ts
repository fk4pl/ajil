// Pattern: Repository, see docs/DESIGN.md
// Owner: Phase 1 (credit rules) / Phase 5 (policy versioning).
import type { CreditPolicy } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const CREDIT_POLICY_REPOSITORY = Symbol('CREDIT_POLICY_REPOSITORY');

export type CreditPolicyWithCreator = CreditPolicy & { createdBy: { name: string } };

/** The values of a new policy version. */
export interface NewCreditPolicy {
  version: number;
  effectiveFrom: Date;
  defaultPaymentTermDays: number;
  maxOverdueDaysBeforeHold: number;
  dueSoonReminderDays: number;
  createdById: string;
}

/**
 * Policies are never updated: a change is saved as a new version with its own
 * effectiveFrom, so every past credit decision can name the version it used.
 */
export interface CreditPolicyRepository {
  /** The policy in force at the given moment (highest version with effectiveFrom <= at). */
  findActive(at: Date, tx?: TransactionClient): Promise<CreditPolicy | null>;
  /** Every version, newest first. */
  findAll(): Promise<CreditPolicyWithCreator[]>;
  /** The highest version, even if it is not in force yet. */
  findLatest(tx?: TransactionClient): Promise<CreditPolicy | null>;
  /** A second version with the same number throws a 409 DomainError. */
  create(policy: NewCreditPolicy, tx?: TransactionClient): Promise<CreditPolicy>;
}
