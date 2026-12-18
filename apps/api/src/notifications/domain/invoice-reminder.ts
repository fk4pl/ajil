import { Invoice, InvoiceStatus, type InvoiceData } from '../../invoicing/domain/invoice';
import { businessDate, daysBetween } from '../../shared/domain/business-calendar';
import type { Money } from '../../shared/domain/money';

/** Same values as the Prisma NotificationType enum, without depending on Prisma. */
export type ReminderType = 'INVOICE_DUE_SOON' | 'INVOICE_OVERDUE';

/** One reminder to send to the users of the invoice's workshop. */
export interface InvoiceReminder {
  type: ReminderType;
  invoiceId: string;
  invoiceNumber: string;
  workshopId: string;
  openAmount: Money;
  /** The Istanbul date the reminder belongs to ("YYYY-MM-DD"). */
  date: string;
  /**
   * "TYPE:<invoiceId>:<date>". Stored (per user) in the unique
   * Notification.dedupKey column, so running the job twice on the same day
   * cannot create a second reminder for the same invoice.
   */
  dedupKey: string;
  message: string;
}

/**
 * Decides whether an invoice needs a reminder today. The open amount and the
 * status come from the Invoice domain class (payment allocations, advances
 * and return credits are already in it), so a paid invoice never gets one.
 *
 *  - OVERDUE status                          -> INVOICE_OVERDUE
 *  - open and due within `dueSoonDays` days  -> INVOICE_DUE_SOON
 *  - otherwise                               -> no reminder
 *
 * "Today" and "days until due" are Istanbul calendar days.
 */
export function reminderFor(
  data: InvoiceData,
  now: Date,
  dueSoonDays: number,
): InvoiceReminder | null {
  const invoice = Invoice.from(data);
  const status = invoice.status(now);
  if (status === InvoiceStatus.PAID) return null;

  const today = businessDate(now);
  const dueDay = businessDate(invoice.dueDate);
  const open = invoice.openAmount;

  if (status === InvoiceStatus.OVERDUE) {
    const days = invoice.overdueDays(now);
    const late = days > 0 ? `${days} day${days === 1 ? '' : 's'} overdue` : 'overdue';
    return build(
      'INVOICE_OVERDUE',
      data,
      open,
      today,
      `Invoice ${data.number} is ${late} (due ${dueDay}). Open amount: ${lira(open)}.`,
    );
  }

  const daysLeft = daysBetween(today, dueDay);
  if (daysLeft > dueSoonDays) return null;
  return build(
    'INVOICE_DUE_SOON',
    data,
    open,
    today,
    `Invoice ${data.number} is due ${whenDue(daysLeft)} (${dueDay}). Open amount: ${lira(open)}.`,
  );
}

function build(
  type: ReminderType,
  data: InvoiceData,
  openAmount: Money,
  date: string,
  message: string,
): InvoiceReminder {
  return {
    type,
    invoiceId: data.id,
    invoiceNumber: data.number,
    workshopId: data.workshopId,
    openAmount,
    date,
    dedupKey: `${type}:${data.id}:${date}`,
    message,
  };
}

function whenDue(daysLeft: number): string {
  if (daysLeft <= 0) return 'today';
  if (daysLeft === 1) return 'tomorrow';
  return `in ${daysLeft} days`;
}

function lira(amount: Money): string {
  return `${amount.toString()} TRY`;
}
