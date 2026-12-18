import { Money } from '../../shared/domain/money';
import { FifoAllocationStrategy } from '../../payments/domain/fifo-allocation.strategy';
import type { OpenInvoice } from '../../payments/domain/payment-allocation-strategy';
import { planReturnCredit, unusedReturnCredit } from './return-credit';

const day = (n: number) => new Date(Date.UTC(2026, 0, n));
const open = (id: string, dueDay: number, kurus: number): OpenInvoice => ({
  invoiceId: id,
  number: `INV-${id}`,
  issueDate: day(dueDay - 30),
  dueDate: day(dueDay),
  openAmount: Money.fromKurus(kurus),
});
const fifo = new FifoAllocationStrategy();

function plan(credit: number, own: string, invoices: OpenInvoice[]) {
  const result = planReturnCredit(Money.fromKurus(credit), own, invoices, fifo);
  return {
    allocations: result.allocations.map((a) => [a.invoiceId, a.amount.toKurus()]),
    remainder: result.remainder.toKurus(),
  };
}

describe('Return credit', () => {
  describe('planReturnCredit', () => {
    it('credits the return’s own invoice first, even if another invoice is older', () => {
      expect(plan(1_000, 'own', [open('old', 1, 5_000), open('own', 20, 3_000)])).toEqual({
        allocations: [['own', 1_000]],
        remainder: 0,
      });
    });

    it('sends the excess over the own invoice to the other open invoices, oldest due date first', () => {
      expect(
        plan(5_000, 'own', [open('b', 15, 4_000), open('own', 20, 1_000), open('a', 5, 2_000)]),
      ).toEqual({
        allocations: [
          ['own', 1_000],
          ['a', 2_000],
          ['b', 2_000],
        ],
        remainder: 0,
      });
    });

    it('on a fully paid invoice, gives the whole credit to other invoices', () => {
      expect(plan(1_500, 'own', [open('own', 1, 0), open('next', 30, 1_000)])).toEqual({
        allocations: [['next', 1_000]],
        remainder: 500,
      });
    });

    it('keeps everything as unused credit when no invoice is open', () => {
      expect(plan(1_500, 'own', [open('own', 1, 0)])).toEqual({
        allocations: [],
        remainder: 1_500,
      });
    });
  });

  describe('unusedReturnCredit', () => {
    it('is the received total minus what was already applied', () => {
      const ret = {
        status: 'RECEIVED',
        lines: [{ amount: 1_000 }, { amount: 500 }],
        allocations: [{ amount: 900 }],
      };
      expect(unusedReturnCredit(ret).toKurus()).toBe(600);
    });

    it('is zero for a return that was not received', () => {
      for (const status of ['REQUESTED', 'APPROVED', 'REJECTED']) {
        expect(
          unusedReturnCredit({ status, lines: [{ amount: 1_000 }], allocations: [] }).isZero(),
        ).toBe(true);
      }
    });
  });
});
