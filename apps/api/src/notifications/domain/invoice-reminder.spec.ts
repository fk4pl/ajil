import type { InvoiceData } from '../../invoicing/domain/invoice';
import { reminderFor } from './invoice-reminder';

// 10:00 in Istanbul (UTC+3) on 18 December 2026.
const now = new Date('2026-12-18T07:00:00Z');
const DUE_SOON_DAYS = 3;

function invoice(overrides: Partial<InvoiceData> = {}): InvoiceData {
  return {
    id: 'inv-1',
    number: 'INV-2026-0001',
    workshopId: 'w1',
    issueDate: new Date('2026-11-18T07:00:00Z'),
    dueDate: new Date('2026-12-20T07:00:00Z'),
    amount: 100_000,
    allocations: [],
    returnCredits: [],
    ...overrides,
  };
}

describe('Invoice reminder rule', () => {
  it('creates a DUE_SOON reminder for an open invoice due within the reminder window', () => {
    const reminder = reminderFor(invoice(), now, DUE_SOON_DAYS);

    expect(reminder).toMatchObject({
      type: 'INVOICE_DUE_SOON',
      invoiceId: 'inv-1',
      workshopId: 'w1',
      date: '2026-12-18',
      dedupKey: 'INVOICE_DUE_SOON:inv-1:2026-12-18',
    });
    expect(reminder!.openAmount.toKurus()).toBe(100_000);
    expect(reminder!.message).toBe(
      'Invoice INV-2026-0001 is due in 2 days (2026-12-20). Open amount: 1000.00 TRY.',
    );
  });

  it('includes the last day of the window and skips the day after it', () => {
    const lastDay = invoice({ dueDate: new Date('2026-12-21T07:00:00Z') }); // 3 days
    const dayAfter = invoice({ dueDate: new Date('2026-12-22T07:00:00Z') }); // 4 days

    expect(reminderFor(lastDay, now, DUE_SOON_DAYS)?.type).toBe('INVOICE_DUE_SOON');
    expect(reminderFor(dayAfter, now, DUE_SOON_DAYS)).toBeNull();
  });

  it('says "today" for an invoice due later today', () => {
    const dueToday = invoice({ dueDate: new Date('2026-12-18T15:00:00Z') });
    expect(reminderFor(dueToday, now, DUE_SOON_DAYS)?.message).toContain('is due today');
  });

  it('creates an OVERDUE reminder with the number of days past due', () => {
    const overdue = invoice({ dueDate: new Date('2026-12-08T07:00:00Z') });
    const reminder = reminderFor(overdue, now, DUE_SOON_DAYS);

    expect(reminder?.type).toBe('INVOICE_OVERDUE');
    expect(reminder?.dedupKey).toBe('INVOICE_OVERDUE:inv-1:2026-12-18');
    expect(reminder?.message).toContain('is 10 days overdue (due 2026-12-08)');
  });

  it('uses the open amount after partial payments and return credits', () => {
    const partly = invoice({
      allocations: [{ amount: 30_000 }],
      returnCredits: [{ amount: 20_000 }],
    });
    expect(reminderFor(partly, now, DUE_SOON_DAYS)?.openAmount.toKurus()).toBe(50_000);
  });

  it('sends no reminder for an invoice paid in full by an advance', () => {
    // An advance is applied as a payment allocation when the invoice is issued.
    const paidByAdvance = invoice({ allocations: [{ amount: 100_000 }] });
    expect(reminderFor(paidByAdvance, now, DUE_SOON_DAYS)).toBeNull();
  });

  it('sends no reminder for a past-due invoice closed by a return credit', () => {
    const returned = invoice({
      dueDate: new Date('2026-12-01T07:00:00Z'),
      allocations: [{ amount: 60_000 }],
      returnCredits: [{ amount: 40_000 }],
    });
    expect(reminderFor(returned, now, DUE_SOON_DAYS)).toBeNull();
  });

  it('counts "today" in Istanbul time, not in UTC', () => {
    // 22:30 UTC on 17 Dec is already 01:30 on 18 Dec in Istanbul. The invoice
    // is due on 21 Dec: 3 Istanbul days away (but 4 days away by UTC dates).
    const lateEvening = new Date('2026-12-17T22:30:00Z');
    const reminder = reminderFor(
      invoice({ dueDate: new Date('2026-12-21T10:00:00Z') }),
      lateEvening,
      DUE_SOON_DAYS,
    );

    expect(reminder?.type).toBe('INVOICE_DUE_SOON');
    expect(reminder?.date).toBe('2026-12-18');
    expect(reminder?.dedupKey).toBe('INVOICE_DUE_SOON:inv-1:2026-12-18');
  });
});
