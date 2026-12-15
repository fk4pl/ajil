// Pattern: Repository, see docs/DESIGN.md
// Owner: Phase 5 (notifications). Extend this interface as the module needs.
import type { Notification, Prisma } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const NOTIFICATION_REPOSITORY = Symbol('NOTIFICATION_REPOSITORY');

export interface NotificationRepository {
  create(data: Prisma.NotificationUncheckedCreateInput, tx?: TransactionClient): Promise<Notification>;
  findByUser(userId: string): Promise<Notification[]>;
  markRead(id: string, userId: string): Promise<void>;
}
