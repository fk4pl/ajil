// Pattern: Repository, see docs/DESIGN.md
import type { Role } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const USER_ADMIN_REPOSITORY = Symbol('USER_ADMIN_REPOSITORY');

/** A user as the admin's user list shows it (never the password hash). */
export interface UserSummary {
  id: string;
  email: string;
  name: string;
  role: Role;
  workshopId: string | null;
  workshopName: string | null;
  createdAt: Date;
}

export interface NewUser {
  email: string;
  name: string;
  passwordHash: string;
  role: Role;
  workshopId: string | null;
}

export interface NewWorkshopAccount {
  name: string;
  taxNumber: string;
  phone: string;
  address: string;
  creditLimit: number; // kuruş
  paymentTermDays: number;
  /** The admin; recorded on the first row of the credit terms history. */
  createdById: string;
}

/**
 * User management for the supplier admin. Kept apart from the login's
 * two-method UserRepository, so the login does not depend on writing methods.
 */
export interface UserAdminRepository {
  /** Supplier users first, then workshop users, each by name. */
  findAll(): Promise<UserSummary[]>;
  emailExists(email: string, tx?: TransactionClient): Promise<boolean>;
  taxNumberExists(taxNumber: string, tx?: TransactionClient): Promise<boolean>;
  /**
   * Creates the workshop, its credit account and the first row of its credit
   * terms history (0 → the first limit). Call it inside a transaction.
   */
  createWorkshopAccount(
    workshop: NewWorkshopAccount,
    tx: TransactionClient,
  ): Promise<{ id: string; name: string }>;
  createUser(user: NewUser, tx?: TransactionClient): Promise<UserSummary>;
}
