// Pattern: Repository, see docs/DESIGN.md
// Owner: Phase 5 (notifications). Phase 2 added createForWorkshopUsers for the event listeners.
import type { Notification, NotificationType, Prisma } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const NOTIFICATION_REPOSITORY = Symbol('NOTIFICATION_REPOSITORY');

/** A message for every user of one workshop. */
export interface WorkshopNotification {
  workshopId: string;
  type: NotificationType;
  message: string;
  relatedInvoiceId?: string;
}

export interface NotificationRepository {
  create(
    data: Prisma.NotificationUncheckedCreateInput,
    tx?: TransactionClient,
  ): Promise<Notification>;
  /** Creates one notification per user of the workshop; returns how many were created. */
  createForWorkshopUsers(
    notification: WorkshopNotification,
    tx?: TransactionClient,
  ): Promise<number>;
  findByUser(userId: string): Promise<Notification[]>;
  markRead(id: string, userId: string): Promise<void>;
}
