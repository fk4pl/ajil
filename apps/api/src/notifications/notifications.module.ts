import { Module } from '@nestjs/common';
import { CreditModule } from '../credit/credit.module';
import { InvoicingModule } from '../invoicing/invoicing.module';
import { DomainEventNotificationListener } from './listeners/domain-event-notification.listener';
import { NotificationService } from './notification.service';
import { NotificationsController } from './notifications.controller';
import { ReminderJob } from './reminder.job';
import { ReminderService } from './reminder.service';
import { NOTIFICATION_REPOSITORY } from './repositories/notification.repository';
import { PrismaNotificationRepository } from './repositories/prisma-notification.repository';

/**
 * Notifications, the domain event listener (Observer) and the daily reminders. The reminders read invoices (invoicing) and the
 * reminder window of the active credit policy (credit).
 */
@Module({
  imports: [InvoicingModule, CreditModule],
  controllers: [NotificationsController],
  providers: [
    DomainEventNotificationListener,
    NotificationService,
    ReminderService,
    ReminderJob,
    { provide: NOTIFICATION_REPOSITORY, useClass: PrismaNotificationRepository },
  ],
})
export class NotificationsModule {}
