import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Notification, NotificationType } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import {
  NOTIFICATION_REPOSITORY,
  type NotificationRepository,
} from './repositories/notification.repository';

/** What the API returns for a notification. */
export interface NotificationView {
  id: string;
  type: NotificationType;
  message: string;
  relatedInvoiceId: string | null;
  readAt: Date | null;
  createdAt: Date;
}

/**
 * Reading and marking notifications. Every user only ever sees their own:
 * the user id always comes from the login (JWT), never from the request.
 */
@Injectable()
export class NotificationService {
  constructor(
    @Inject(NOTIFICATION_REPOSITORY) private readonly notifications: NotificationRepository,
  ) {}

  async list(user: AuthUser): Promise<NotificationView[]> {
    return (await this.notifications.findByUser(user.id)).map(toView);
  }

  /** 404 (not 403) for someone else's notification, so ids of others are not revealed. */
  async markRead(user: AuthUser, id: string): Promise<void> {
    if (!(await this.notifications.markRead(id, user.id))) {
      throw new NotFoundException('Notification not found.');
    }
  }
}

function toView(n: Notification): NotificationView {
  return {
    id: n.id,
    type: n.type,
    message: n.message,
    relatedInvoiceId: n.relatedInvoiceId,
    readAt: n.readAt,
    createdAt: n.createdAt,
  };
}
