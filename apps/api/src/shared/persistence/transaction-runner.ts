import { Prisma } from '@prisma/client';

/**
 * A database transaction handle. Repository methods accept it as an optional
 * last argument so that a service can run several repository calls atomically.
 */
export type TransactionClient = Prisma.TransactionClient;

/** Injection token for {@link TransactionRunner}. */
export const TRANSACTION_RUNNER = Symbol('TRANSACTION_RUNNER');

/**
 * Lets a service define a transaction boundary without depending on Prisma
 * directly (Dependency Inversion). Unit tests can provide a fake that just
 * calls `work(undefined)`.
 */
export interface TransactionRunner {
  run<T>(work: (tx: TransactionClient) => Promise<T>): Promise<T>;
}
