import { OrderStatus } from '@prisma/client';
import type { CreditCheckSnapshot } from '../../credit/domain/credit-check-result';
import { DomainError } from '../../shared/domain/domain-error';
import { Order, OrderableProduct, OrderDecision } from './order';
import { IllegalOrderTransitionError } from './order-state';

const brakePads: OrderableProduct = {
  id: 'p1',
  name: 'Brake pads',
  unitPrice: 85_000,
  active: true,
};
const oilFilter: OrderableProduct = {
  id: 'p2',
  name: 'Oil filter',
  unitPrice: 12_550,
  active: true,
};

const decision: OrderDecision = {
  decidedById: 'staff-1',
  decidedAt: new Date('2026-12-16T10:00:00Z'),
  snapshot: { rules: [] } as unknown as CreditCheckSnapshot,
  policyVersion: 1,
};

const afterApproval = new Date('2026-12-17T09:00:00Z');

function newOrder(): Order {
  return Order.place({
    workshopId: 'w1',
    createdById: 'u1',
    items: [
      { product: brakePads, quantity: 2 },
      { product: oilFilter, quantity: 3 },
    ],
  });
}

describe('Order', () => {
  describe('placing an order', () => {
    it('starts as PENDING_APPROVAL with line totals and the order total in kuruş', () => {
      const order = newOrder();
      expect(order.status).toBe(OrderStatus.PENDING_APPROVAL);
      expect(order.lines.map((l) => l.lineTotal.toKurus())).toEqual([170_000, 37_650]);
      expect(order.totalAmount.toKurus()).toBe(207_650);
    });

    it('rejects an empty order', () => {
      expect(() => Order.place({ workshopId: 'w1', createdById: 'u1', items: [] })).toThrow(
        DomainError,
      );
    });

    it('rejects an inactive product', () => {
      const inactive = { ...brakePads, active: false };
      expect(() =>
        Order.place({
          workshopId: 'w1',
          createdById: 'u1',
          items: [{ product: inactive, quantity: 1 }],
        }),
      ).toThrow(/no longer sold/);
    });

    it.each([0, -1, 1.5])('rejects quantity %p', (quantity) => {
      expect(() =>
        Order.place({
          workshopId: 'w1',
          createdById: 'u1',
          items: [{ product: brakePads, quantity }],
        }),
      ).toThrow(/positive whole number/);
    });

    it('rejects the same product twice', () => {
      expect(() =>
        Order.place({
          workshopId: 'w1',
          createdById: 'u1',
          items: [
            { product: brakePads, quantity: 1 },
            { product: brakePads, quantity: 2 },
          ],
        }),
      ).toThrow(/more than once/);
    });

    it('rejects an order whose total does not fit in a database money column', () => {
      const expensive: OrderableProduct = { ...brakePads, unitPrice: 1_000_000_000 };
      expect(() =>
        Order.place({
          workshopId: 'w1',
          createdById: 'u1',
          items: [{ product: expensive, quantity: 3 }],
        }),
      ).toThrow(/too large/);
    });
  });

  describe('transitions', () => {
    it('stores the decision and snapshot when approved', () => {
      const order = newOrder();
      order.approve(decision);
      expect(order.status).toBe(OrderStatus.APPROVED);
      expect(order.decision).toBe(decision);
      expect(order.rejectionReason).toBeNull();
    });

    it('stores the reason when rejected', () => {
      const order = newOrder();
      order.reject('  Over the limit  ', decision);
      expect(order.status).toBe(OrderStatus.REJECTED);
      expect(order.rejectionReason).toBe('Over the limit');
    });

    it('requires a rejection reason', () => {
      expect(() => newOrder().reject(' ', decision)).toThrow(/reason is required/);
    });

    it('can be cancelled while pending', () => {
      const order = newOrder();
      const at = new Date();
      order.cancel(at);
      expect(order.status).toBe(OrderStatus.CANCELLED);
      expect(order.cancelledAt).toBe(at);
    });

    it('cannot be cancelled after approval', () => {
      const order = newOrder();
      order.approve(decision);
      expect(() => order.cancel()).toThrow(IllegalOrderTransitionError);
      expect(order.status).toBe(OrderStatus.APPROVED);
    });

    it('cannot be approved twice', () => {
      const order = newOrder();
      order.approve(decision);
      expect(() => order.approve(decision)).toThrow(IllegalOrderTransitionError);
    });

    it('cannot deliver a rejected order and keeps its status', () => {
      const order = newOrder();
      order.reject('No', decision);
      expect(() => order.markDelivered()).toThrow(IllegalOrderTransitionError);
      expect(order.status).toBe(OrderStatus.REJECTED);
    });

    it('can be delivered after approval', () => {
      const order = newOrder();
      order.approve(decision);
      order.markDelivered(afterApproval, afterApproval);
      expect(order.status).toBe(OrderStatus.DELIVERED);
    });

    it('refuses a delivery date in the future and stays APPROVED', () => {
      const order = newOrder();
      order.approve(decision);
      const tomorrow = new Date(afterApproval.getTime() + 24 * 60 * 60 * 1000);
      expect(() => order.markDelivered(tomorrow, afterApproval)).toThrow(DomainError);
      expect(order.status).toBe(OrderStatus.APPROVED);
    });

    it('refuses a delivery date before the approval', () => {
      const order = newOrder();
      order.approve(decision);
      const beforeApproval = new Date('2026-12-15T10:00:00Z');
      expect(() => order.markDelivered(beforeApproval, afterApproval)).toThrow(
        expect.objectContaining({ code: 'INVALID_DELIVERY_DATE' }),
      );
    });
  });

  describe('restoring from the database', () => {
    it('rebuilds status, lines and decision', () => {
      const order = Order.restore({
        id: 'o1',
        workshopId: 'w1',
        status: OrderStatus.APPROVED,
        createdById: 'u1',
        createdAt: new Date(),
        lines: [{ productId: 'p1', quantity: 2, unitPrice: 500, lineTotal: 1_000 }],
        decidedById: 'staff-1',
        decidedAt: decision.decidedAt,
        rejectionReason: null,
        cancelledAt: null,
        creditCheckSnapshot: decision.snapshot,
        policyVersion: 1,
      });
      expect(order.status).toBe(OrderStatus.APPROVED);
      expect(order.totalAmount.toKurus()).toBe(1_000);
      expect(order.decision?.decidedById).toBe('staff-1');
      expect(() => order.approve(decision)).toThrow(IllegalOrderTransitionError);
    });
  });
});
