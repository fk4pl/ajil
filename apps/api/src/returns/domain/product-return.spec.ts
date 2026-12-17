import { ReturnStatus } from '@prisma/client';
import { DomainError } from '../../shared/domain/domain-error';
import { ProductReturn, returnableQuantity, type ReturnableInvoiceLine } from './product-return';
import { IllegalReturnTransitionError } from './return-state';

const lines: ReturnableInvoiceLine[] = [
  { id: 'l1', quantity: 4, unitPrice: 1_450, alreadyReturned: 1 },
  { id: 'l2', quantity: 5, unitPrice: 300, alreadyReturned: 0 },
];

function request(items: { invoiceLineId: string; quantity: number }[], reason = 'Wrong part') {
  return ProductReturn.request({
    invoiceId: 'inv',
    workshopId: 'w1',
    requestedById: 'u1',
    reason,
    invoiceLines: lines,
    items,
  });
}

describe('ProductReturn', () => {
  describe('request', () => {
    it('creates a REQUESTED return priced at the invoice unit price', () => {
      const ret = request([
        { invoiceLineId: 'l1', quantity: 2 },
        { invoiceLineId: 'l2', quantity: 1 },
      ]);
      expect(ret.status).toBe(ReturnStatus.REQUESTED);
      expect(ret.lines.map((l) => l.amount.toKurus())).toEqual([2_900, 300]);
      expect(ret.totalAmount.toKurus()).toBe(3_200);
    });

    it('allows exactly the returnable quantity (invoiced minus already returned)', () => {
      expect(returnableQuantity(lines[0])).toBe(3);
      expect(request([{ invoiceLineId: 'l1', quantity: 3 }]).totalAmount.toKurus()).toBe(4_350);
    });

    it('rejects a quantity above the returnable quantity', () => {
      expect(() => request([{ invoiceLineId: 'l1', quantity: 4 }])).toThrow(
        expect.objectContaining({ code: 'RETURN_QUANTITY_EXCEEDED' }),
      );
    });

    it.each([
      [
        'a line that is not on the invoice',
        [{ invoiceLineId: 'x', quantity: 1 }],
        'INVOICE_LINE_NOT_FOUND',
      ],
      ['no lines', [], 'EMPTY_RETURN'],
      ['a zero quantity', [{ invoiceLineId: 'l2', quantity: 0 }], 'INVALID_QUANTITY'],
      [
        'the same line twice',
        [
          { invoiceLineId: 'l2', quantity: 1 },
          { invoiceLineId: 'l2', quantity: 1 },
        ],
        'DUPLICATE_RETURN_LINE',
      ],
    ])('refuses %s', (_label, items, code) => {
      expect(() => request(items)).toThrow(expect.objectContaining({ code }));
    });

    it('requires a reason', () => {
      expect(() => request([{ invoiceLineId: 'l2', quantity: 1 }], '  ')).toThrow(DomainError);
    });
  });

  describe('lifecycle', () => {
    it('records who approved and received it, and when', () => {
      const ret = request([{ invoiceLineId: 'l2', quantity: 1 }]);
      const decided = new Date('2026-12-01');
      const received = new Date('2026-12-03');
      ret.approve('staff', decided);
      ret.receive('staff2', received);
      expect(ret.status).toBe(ReturnStatus.RECEIVED);
      expect([ret.decidedById, ret.decidedAt, ret.receivedById, ret.receivedAt]).toEqual([
        'staff',
        decided,
        'staff2',
        received,
      ]);
    });

    it('stores the rejection reason and refuses an empty one', () => {
      const ret = request([{ invoiceLineId: 'l2', quantity: 1 }]);
      expect(() => ret.reject('staff', '')).toThrow(DomainError);
      ret.reject('staff', ' Parts were used ');
      expect(ret.status).toBe(ReturnStatus.REJECTED);
      expect(ret.rejectionReason).toBe('Parts were used');
    });

    it('cannot be received before it is approved', () => {
      const ret = request([{ invoiceLineId: 'l2', quantity: 1 }]);
      expect(() => ret.receive('staff')).toThrow(IllegalReturnTransitionError);
    });

    it('is rebuilt from database data with its status and amounts', () => {
      const ret = ProductReturn.restore({
        id: 'r1',
        invoiceId: 'inv',
        workshopId: 'w1',
        status: ReturnStatus.APPROVED,
        reason: 'x',
        requestedById: 'u1',
        createdAt: new Date(),
        decidedById: 's',
        decidedAt: new Date(),
        rejectionReason: null,
        receivedById: null,
        receivedAt: null,
        lines: [{ invoiceLineId: 'l1', quantity: 2, amount: 2_900 }],
      });
      expect(ret.status).toBe(ReturnStatus.APPROVED);
      expect(ret.totalAmount.toKurus()).toBe(2_900);
      expect(() => ret.approve('s')).toThrow(IllegalReturnTransitionError);
    });
  });
});
