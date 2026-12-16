import { Injectable } from '@nestjs/common';
import { Role, type Notification, type Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import { NotificationRepository, WorkshopNotification } from './notification.repository';

/**
 * Added in Phase 2 for the domain event listeners (createForWorkshopUsers).
 * The other methods are small and follow the Phase 0 interface; Phase 5
 * (notifications owner) builds the screens and reminders on top of them.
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
      })),
    });
    return result.count;
  }

  findByUser(userId: string): Promise<Notification[]> {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Only the owner can mark a notification as read. */
  async markRead(id: string, userId: string): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
  }
}
