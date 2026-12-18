import type { CreditPolicy } from '@prisma/client';
import type { CreditPolicyRepository } from '../credit/repositories/credit-policy.repository';
import type {
  InvoiceForDisplay,
  InvoiceRepository,
} from '../invoicing/repositories/invoice.repository';
import type { AuditLogRepository, AuditRecord } from '../shared/audit/audit-log.repository';
import { DomainError } from '../shared/domain/domain-error';
import type {
  NotificationRepository,
  WorkshopNotification,
} from './repositories/notification.repository';
import { ReminderService } from './reminder.service';

// 10:00 in Istanbul on 18 December 2026.
const now = new Date('2026-12-18T07:00:00Z');
const day = (d: number) => new Date(Date.UTC(2026, 11, d, 7));

const policy = {
  id: 'p1',
  version: 2,
  dueSoonReminderDays: 3,
  maxOverdueDaysBeforeHold: 15,
} as CreditPolicy;

function invoice(id: string, dueDate: Date, paid = 0): InvoiceForDisplay {
  return {
    id,
    number: `INV-${id}`,
    workshopId: 'w1',
    issueDate: day(1),
    dueDate,
    amount: 10_000,
    allocations: paid ? [{ amount: paid }] : [],
    returnCredits: [],
  } as unknown as InvoiceForDisplay;
}

/** Remembers the dedup keys like the unique index does: a repeated key is skipped. */
class FakeNotifications {
  sent: WorkshopNotification[] = [];
  private keys = new Set<string>();

  async createForWorkshopUsers(n: WorkshopNotification): Promise<number> {
    if (n.dedupKey && this.keys.has(n.dedupKey)) return 0;
    if (n.dedupKey) this.keys.add(n.dedupKey);
    this.sent.push(n);
    return 1;
  }
}

describe('ReminderService', () => {
  let invoices: InvoiceForDisplay[];
  let activePolicy: CreditPolicy | null;
  let notifications: FakeNotifications;
  let audits: AuditRecord[];
  let service: ReminderService;

  beforeEach(() => {
    invoices = [
      invoice('due-soon', day(20)),
      invoice('overdue', day(10), 4_000),
      invoice('later', day(28)),
      invoice('paid', day(19), 10_000),
    ];
    activePolicy = policy;
    notifications = new FakeNotifications();
    audits = [];
    service = new ReminderService(
      { findMany: async () => invoices } as unknown as InvoiceRepository,
      { findActive: async () => activePolicy } as unknown as CreditPolicyRepository,
      notifications as unknown as NotificationRepository,
      { record: async (entry: AuditRecord) => void audits.push(entry) } as AuditLogRepository,
    );
  });

  it('notifies the workshop about due-soon and overdue invoices only', async () => {
    const result = await service.run(null, now);

    expect(result).toEqual({
      date: '2026-12-18',
      policyVersion: 2,
      dueSoonReminderDays: 3,
      dueSoonInvoices: 1,
      overdueInvoices: 1,
      notificationsCreated: 2,
    });
    expect(notifications.sent).toEqual([
      expect.objectContaining({
        workshopId: 'w1',
        type: 'INVOICE_DUE_SOON',
        relatedInvoiceId: 'due-soon',
        dedupKey: 'INVOICE_DUE_SOON:due-soon:2026-12-18',
      }),
      expect.objectContaining({
        type: 'INVOICE_OVERDUE',
        relatedInvoiceId: 'overdue',
        message: expect.stringContaining('Open amount: 60.00 TRY'),
      }),
    ]);
  });

  it('creates no duplicates when it runs twice on the same day', async () => {
    await service.run(null, now);
    const second = await service.run(null, new Date('2026-12-18T15:00:00Z'));

    expect(second.notificationsCreated).toBe(0);
    expect(second.dueSoonInvoices).toBe(1);
    expect(notifications.sent).toHaveLength(2);
  });

  it('reminds again on the next day', async () => {
    await service.run(null, now);
    const nextDay = await service.run(null, new Date('2026-12-19T07:00:00Z'));
    expect(nextDay.notificationsCreated).toBe(2);
  });

  it('uses the reminder window of the policy in force', async () => {
    activePolicy = { ...policy, dueSoonReminderDays: 10 };
    const result = await service.run(null, now);
    expect(result.dueSoonInvoices).toBe(2); // "later" (due in 10 days) is now inside the window
  });

  it('records who started the run in the audit log', async () => {
    await service.run(null, now);
    await service.run('admin-1', now);

    expect(audits.map((a) => [a.actorId, a.action])).toEqual([
      [null, 'REMINDER_JOB_RUN'],
      ['admin-1', 'REMINDER_JOB_RUN_MANUALLY'],
    ]);
    expect(audits[0]).toMatchObject({ entityType: 'ReminderJob', entityId: '2026-12-18' });
  });

  it('fails with a clear error when no credit policy is in force', async () => {
    activePolicy = null;
    await expect(service.run(null, now)).rejects.toThrow(DomainError);
    expect(notifications.sent).toHaveLength(0);
  });
});
