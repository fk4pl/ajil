import { DomainError } from '../../shared/domain/domain-error';
import { Money } from '../../shared/domain/money';
import { FifoAllocationStrategy } from './fifo-allocation.strategy';
import type { AllocationPlan, OpenInvoice } from './payment-allocation-strategy';

const day = (n: number) => new Date(Date.UTC(2026, 0, n));

function invoice(
  number: string,
  dueDay: number,
  open: number,
  issueDay = dueDay - 30,
): OpenInvoice {
  return {
    invoiceId: `id-${number}`,
    number,
    issueDate: day(issueDay),
    dueDate: day(dueDay),
    openAmount: Money.fromKurus(open),
  };
}

/** The plan as plain numbers, easier to compare. */
function summary(plan: AllocationPlan) {
  return {
    allocations: plan.allocations.map((a) => [a.invoiceId, a.amount.toKurus()]),
    remainder: plan.remainder.toKurus(),
  };
}

describe('FifoAllocationStrategy', () => {
  const fifo = new FifoAllocationStrategy();

  it('pays an invoice exactly and leaves no remainder', () => {
    const plan = fifo.allocate(Money.fromKurus(5_000), [invoice('INV-1', 10, 5_000)]);
    expect(summary(plan)).toEqual({ allocations: [['id-INV-1', 5_000]], remainder: 0 });
  });

  it('pays part of an invoice when the amount is smaller than its open amount', () => {
    const plan = fifo.allocate(Money.fromKurus(2_000), [invoice('INV-1', 10, 5_000)]);
    expect(summary(plan)).toEqual({ allocations: [['id-INV-1', 2_000]], remainder: 0 });
  });

  it('starts with the oldest due date and spreads over several invoices', () => {
    const plan = fifo.allocate(Money.fromKurus(7_000), [
      invoice('INV-3', 20, 4_000),
      invoice('INV-1', 5, 3_000),
      invoice('INV-2', 12, 6_000),
    ]);
    expect(summary(plan)).toEqual({
      allocations: [
        ['id-INV-1', 3_000],
        ['id-INV-2', 4_000],
      ],
      remainder: 0,
    });
  });

  it('returns the overpayment as remainder (advance) after every invoice is covered', () => {
    const plan = fifo.allocate(Money.fromKurus(10_000), [
      invoice('INV-1', 5, 3_000),
      invoice('INV-2', 12, 2_500),
    ]);
    expect(summary(plan)).toEqual({
      allocations: [
        ['id-INV-1', 3_000],
        ['id-INV-2', 2_500],
      ],
      remainder: 4_500,
    });
  });

  it('skips invoices that are already paid', () => {
    const plan = fifo.allocate(Money.fromKurus(1_000), [
      invoice('INV-1', 5, 0),
      invoice('INV-2', 12, 2_500),
    ]);
    expect(summary(plan)).toEqual({ allocations: [['id-INV-2', 1_000]], remainder: 0 });
  });

  it('breaks a due-date tie by issue date and then by invoice number', () => {
    const plan = fifo.allocate(Money.fromKurus(3_000), [
      invoice('INV-9', 10, 1_000, 2),
      invoice('INV-5', 10, 1_000, 1),
      invoice('INV-4', 10, 1_000, 2),
    ]);
    expect(plan.allocations.map((a) => a.invoiceId)).toEqual(['id-INV-5', 'id-INV-4', 'id-INV-9']);
  });

  it('keeps the whole amount as remainder when there is no open invoice', () => {
    const plan = fifo.allocate(Money.fromKurus(1_500), []);
    expect(summary(plan)).toEqual({ allocations: [], remainder: 1_500 });
  });

  it('does not reorder the array it was given', () => {
    const invoices = [invoice('INV-2', 12, 100), invoice('INV-1', 5, 100)];
    fifo.allocate(Money.fromKurus(150), invoices);
    expect(invoices.map((i) => i.number)).toEqual(['INV-2', 'INV-1']);
  });

  it.each([0, -500])('rejects a non-positive amount (%i kuruş)', (kurus) => {
    expect(() => fifo.allocate(Money.fromKurus(kurus), [invoice('INV-1', 5, 100)])).toThrow(
      DomainError,
    );
  });
});
