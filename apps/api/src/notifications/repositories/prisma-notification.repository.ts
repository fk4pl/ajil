import { Injectable } from '@nestjs/common';
import { Role, type Notification, type Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import { NotificationRepository, WorkshopNotification } from './notification.repository';

/**
 * Phase 2 added createForWorkshopUsers for the domain event listeners;
 * Phase 5 added the dedupKey handling used by the daily reminders.
 */
@Injectable()
export class PrismaNotificationRepository implements NotificationRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    data: Prisma.NotificationUncheckedCreateInput,
    tx?: TransactionClient,
  ): Promise<Notification> {
    return (tx ?? this.prisma).notification.create({ data });
  }

  async createForWorkshopUsers(
    notification: WorkshopNotification,
    tx?: TransactionClient,
  ): Promise<number> {
    const db = tx ?? this.prisma;
    const users = await db.user.findMany({
      where: { workshopId: notification.workshopId, role: Role.WORKSHOP },
      select: { id: true },
    });
    const result = await db.notification.createMany({
      data: users.map((user) => ({
        userId: user.id,
        type: notification.type,
        message: notification.message,
        relatedInvoiceId: notification.relatedInvoiceId ?? null,
        // One key per user, because a workshop can have several users.
        dedupKey: notification.dedupKey ? `${notification.dedupKey}:${user.id}` : null,
      })),
      // A row whose dedupKey already exists is skipped by the unique index,
      // so two runs of the reminder job on the same day cannot duplicate it.
      skipDuplicates: true,
    });
    return result.count;
  }

  findByUser(userId: string): Promise<Notification[]> {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Only the owner can mark a notification as read; the userId is part of the filter. */
  async markRead(id: string, userId: string): Promise<boolean> {
    const updated = await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    if (updated.count > 0) return true;
    // Nothing updated: either it was already read, or it is not this user's.
    return (await this.prisma.notification.count({ where: { id, userId } })) > 0;
  }
}
