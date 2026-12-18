import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { BUSINESS_TIME_ZONE } from '../shared/domain/business-calendar';
import { ReminderService } from './reminder.service';

/**
 * Runs the reminder use case every morning at 08:00 Istanbul time. The time
 * zone is given explicitly, so the job runs at the same local time whatever
 * time zone the server uses. Turned off in tests (NODE_ENV=test), where the
 * job is started through the API instead.
 */
@Injectable()
export class ReminderJob {
  private readonly logger = new Logger(ReminderJob.name);

  constructor(private readonly reminders: ReminderService) {}

  @Cron('0 8 * * *', {
    name: 'invoice-reminders',
    timeZone: BUSINESS_TIME_ZONE,
    disabled: process.env.NODE_ENV === 'test',
  })
  async runDaily(): Promise<void> {
    try {
      const result = await this.reminders.run(null);
      this.logger.log(
        `Reminders for ${result.date}: ${result.dueSoonInvoices} due soon, ` +
          `${result.overdueInvoices} overdue, ${result.notificationsCreated} notifications created.`,
      );
    } catch (error) {
      // A failed run must not crash the server; tomorrow's run (or the admin button) retries.
      this.logger.error('The reminder job failed.', error instanceof Error ? error.stack : error);
    }
  }
}
