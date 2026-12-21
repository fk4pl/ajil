import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatMoney } from '../../api/money.ts';
import type { Invoice } from './invoicingApi.ts';
import { invoiceHeaderFields, invoiceStatusText, invoiceSummaryRows } from './invoicePrint.ts';

function invoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: 'i1',
    number: 'INV-2026-0007',
    orderId: 'o1',
    workshopId: 'w1',
    workshopName: 'Çağrı Oto Servis',
    issueDate: '2026-12-01T09:30:00.000Z',
    dueDate: '2026-12-31',
    amount: 250_000,
    paidAmount: 100_000,
    returnedAmount: 30_000,
    openAmount: 120_000,
    status: 'PARTIALLY_PAID',
    overdueDays: 0,
    lines: [],
    ...overrides,
  };
}

/** Turns the fields into { label: value } so a test can read one value by its label. */
const byLabel = (fields: { label: string; value: string }[]) =>
  Object.fromEntries(fields.map((f) => [f.label, f.value]));

describe('invoiceHeaderFields', () => {
  it('lists number, issue date, due date, workshop and status in print order', () => {
    assert.deepEqual(
      invoiceHeaderFields(invoice()).map((f) => f.label),
      ['Invoice number', 'Issue date', 'Due date', 'Workshop', 'Status'],
    );
  });

  it('shows the dates as DD.MM.YYYY and keeps Turkish characters in the workshop name', () => {
    const fields = byLabel(invoiceHeaderFields(invoice()));
    assert.equal(fields['Invoice number'], 'INV-2026-0007');
    assert.equal(fields['Issue date'], '01.12.2026');
    assert.equal(fields['Due date'], '31.12.2026');
    assert.equal(fields['Workshop'], 'Çağrı Oto Servis');
  });
});

describe('invoiceSummaryRows', () => {
  it('shows total, paid, return credit and open amount of a partially paid invoice', () => {
    assert.deepEqual(invoiceSummaryRows(invoice()), [
      { label: 'Total', value: formatMoney(250_000) },
      { label: 'Paid', value: formatMoney(100_000) },
      { label: 'Return credit', value: formatMoney(30_000) },
      { label: 'Open amount', value: formatMoney(120_000) },
    ]);
  });

  it('shows a zero open amount for a paid invoice', () => {
    const paid = invoice({ paidAmount: 250_000, returnedAmount: 0, openAmount: 0, status: 'PAID' });
    assert.equal(byLabel(invoiceSummaryRows(paid))['Open amount'], formatMoney(0));
  });
});

describe('invoiceStatusText', () => {
  it('names each derived status in plain words', () => {
    assert.equal(invoiceStatusText(invoice({ status: 'OPEN' })), 'Open');
    assert.equal(invoiceStatusText(invoice({ status: 'PARTIALLY_PAID' })), 'Partially paid');
    assert.equal(invoiceStatusText(invoice({ status: 'PAID' })), 'Paid');
  });

  it('includes the overdue days, with "day" for exactly one', () => {
    assert.equal(
      invoiceStatusText(invoice({ status: 'OVERDUE', overdueDays: 12 })),
      'Overdue (12 days)',
    );
    assert.equal(
      invoiceStatusText(invoice({ status: 'OVERDUE', overdueDays: 1 })),
      'Overdue (1 day)',
    );
  });
});
