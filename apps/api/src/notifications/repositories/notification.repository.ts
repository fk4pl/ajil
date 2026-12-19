// Pattern: Repository, see docs/DESIGN.md
// Owner: Phase 5 (notifications). Phase 2 added createForWorkshopUsers for the event listeners;
// Phase 5 added dedupKey (reminders) and the result of markRead.
import type { Notification, NotificationType, Prisma } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const NOTIFICATION_REPOSITORY = Symbol('NOTIFICATION_REPOSITORY');

/** A message for every user of one workshop. */
export interface WorkshopNotification {
  workshopId: string;
  type: NotificationType;
  message: string;
  relatedInvoiceId?: string;
  /**
   * Optional. When set, each user gets the notification at most once for this
   * key (the key is stored per user in the unique Notification.dedupKey column);
   * a repeat is silently skipped and not counted.
   */
  dedupKey?: string;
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
  /** The user's own notifications, newest first. */
  findByUser(userId: string): Promise<Notification[]>;
  /**
   * Marks the user's own notification as read (once; later calls keep the
   * first readAt). Returns false if the user has no notification with this id.
   */
  markRead(id: string, userId: string): Promise<boolean>;
}
