import { Inject, Injectable } from '@nestjs/common';
import { NotificationType } from '@prisma/client';
import {
  CREDIT_POLICY_REPOSITORY,
  type CreditPolicyRepository,
} from '../credit/repositories/credit-policy.repository';
import {
  INVOICE_REPOSITORY,
  type InvoiceRepository,
} from '../invoicing/repositories/invoice.repository';
import {
  AUDIT_LOG_REPOSITORY,
  type AuditLogRepository,
} from '../shared/audit/audit-log.repository';
import { businessDate } from '../shared/domain/business-calendar';
import { DomainError } from '../shared/domain/domain-error';
import { reminderFor, type InvoiceReminder } from './domain/invoice-reminder';
import {
  NOTIFICATION_REPOSITORY,
  type NotificationRepository,
} from './repositories/notification.repository';

/** What one run of the reminder job did. */
export interface ReminderRunResult {
  /** The Istanbul date the run counted as "today" ("YYYY-MM-DD"). */
  date: string;
  policyVersion: number;
  dueSoonReminderDays: number;
  /** Invoices that needed a reminder today. */
  dueSoonInvoices: number;
  overdueInvoices: number;
  /** Notifications actually created (0 when the job already ran today). */
  notificationsCreated: number;
}

/**
 * The daily reminder use case: find the invoices that are due soon or overdue
 * and tell their workshop's users. Called by the scheduled ReminderJob and by
 * the admin's "run now" button; both give the same result.
 *
 * Safe to run any number of times a day: each reminder carries a dedup key
 * with the invoice and the date, and the database keeps only the first one.
 */
@Injectable()
export class ReminderService {
  constructor(
    @Inject(INVOICE_REPOSITORY) private readonly invoices: InvoiceRepository,
    @Inject(CREDIT_POLICY_REPOSITORY) private readonly policies: CreditPolicyRepository,
    @Inject(NOTIFICATION_REPOSITORY) private readonly notifications: NotificationRepository,
    @Inject(AUDIT_LOG_REPOSITORY) private readonly audit: AuditLogRepository,
  ) {}

  /** `actorId` is the admin who pressed the button, or null for the scheduled job. */
  async run(actorId: string | null, now: Date = new Date()): Promise<ReminderRunResult> {
    const policy = await this.policies.findActive(now);
    if (!policy) {
      throw new DomainError('NO_ACTIVE_POLICY', 'There is no credit policy in force.');
    }

    // The open amount and status of each invoice come from the Invoice domain
    // class inside reminderFor (payments, advances and return credits included).
    const reminders = (await this.invoices.findMany({}))
      .map((invoice) => reminderFor(invoice, now, policy.dueSoonReminderDays))
      .filter((reminder): reminder is InvoiceReminder => reminder !== null);

    let created = 0;
    for (const reminder of reminders) {
      created += await this.notifications.createForWorkshopUsers({
        workshopId: reminder.workshopId,
        type: NotificationType[reminder.type],
        message: reminder.message,
        relatedInvoiceId: reminder.invoiceId,
        dedupKey: reminder.dedupKey,
      });
    }

    const result: ReminderRunResult = {
      date: businessDate(now),
      policyVersion: policy.version,
      dueSoonReminderDays: policy.dueSoonReminderDays,
      dueSoonInvoices: reminders.filter((r) => r.type === 'INVOICE_DUE_SOON').length,
      overdueInvoices: reminders.filter((r) => r.type === 'INVOICE_OVERDUE').length,
      notificationsCreated: created,
    };
    await this.audit.record({
      actorId,
      action: actorId ? 'REMINDER_JOB_RUN_MANUALLY' : 'REMINDER_JOB_RUN',
      entityType: 'ReminderJob',
      entityId: result.date,
      data: { ...result },
    });
    return result;
  }
}
