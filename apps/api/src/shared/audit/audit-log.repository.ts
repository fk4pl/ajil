// Pattern: Repository, see docs/DESIGN.md
import type { Prisma } from '@prisma/client';
import { TransactionClient } from '../persistence/transaction-runner';

export const AUDIT_LOG_REPOSITORY = Symbol('AUDIT_LOG_REPOSITORY');

export interface AuditRecord {
  actorId: string | null; // null for system jobs
  action: string; // e.g. "ORDER_APPROVED"
  entityType: string; // e.g. "Order"
  entityId: string;
  data?: Prisma.InputJsonValue;
}

export interface AuditLogRepository {
  record(entry: AuditRecord, tx?: TransactionClient): Promise<void>;
}
