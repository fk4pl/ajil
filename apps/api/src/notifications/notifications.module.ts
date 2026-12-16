import { Module } from '@nestjs/common';
import { DomainEventNotificationListener } from './listeners/domain-event-notification.listener';
import { NotificationsController } from './notifications.controller';
import { NOTIFICATION_REPOSITORY } from './repositories/notification.repository';
import { PrismaNotificationRepository } from './repositories/prisma-notification.repository';

/**
 * Phase 5: reminders and notifications. Phase 2 added the domain event
 * listener (Observer) and the repository it uses.
 */
@Module({
  controllers: [NotificationsController],
  providers: [
    DomainEventNotificationListener,
    { provide: NOTIFICATION_REPOSITORY, useClass: PrismaNotificationRepository },
  ],
})
export class NotificationsModule {}
