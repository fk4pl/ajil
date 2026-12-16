import { OrderStatus } from '@prisma/client';
import { IllegalOrderTransitionError, OrderState } from './order-state';
import { orderStateFor } from './states/order-state-factory';

type Action = 'approve' | 'reject' | 'cancel' | 'deliver';
const ACTIONS: Action[] = ['approve', 'reject', 'cancel', 'deliver'];

/** The legal transitions of the order lifecycle (see docs/uml/state-order.puml). */
const LEGAL: Record<OrderStatus, Partial<Record<Action, OrderStatus>>> = {
  PENDING_APPROVAL: {
    approve: OrderStatus.APPROVED,
    reject: OrderStatus.REJECTED,
    cancel: OrderStatus.CANCELLED,
  },
  APPROVED: { deliver: OrderStatus.DELIVERED },
  DELIVERED: {},
  REJECTED: {},
  CANCELLED: {},
};

describe('Order states (State pattern)', () => {
  for (const from of Object.values(OrderStatus)) {
    describe(`from ${from}`, () => {
      for (const action of ACTIONS) {
        const to = LEGAL[from][action];
        if (to) {
          it(`${action} moves the order to ${to}`, () => {
            const next: OrderState = orderStateFor(from)[action]();
            expect(next.status).toBe(to);
          });
        } else {
          it(`${action} is an illegal transition`, () => {
            expect(() => orderStateFor(from)[action]()).toThrow(IllegalOrderTransitionError);
          });
        }
      }
    });
  }

  it('rebuilds a state object with the same status from the database value', () => {
    for (const status of Object.values(OrderStatus)) {
      expect(orderStateFor(status).status).toBe(status);
    }
  });

  it('marks DELIVERED, REJECTED and CANCELLED as final states', () => {
    const finals = Object.values(OrderStatus).filter((s) => orderStateFor(s).isFinal());
    expect(finals.sort()).toEqual(['CANCELLED', 'DELIVERED', 'REJECTED']);
  });

  it('returns a meaningful 409 error when delivering a rejected order', () => {
    try {
      orderStateFor(OrderStatus.REJECTED).deliver();
      fail('expected an error');
    } catch (error) {
      const e = error as IllegalOrderTransitionError;
      expect(e.code).toBe('ILLEGAL_ORDER_TRANSITION');
      expect(e.statusCode).toBe(409);
      expect(e.message).toBe('An order that is REJECTED cannot be delivered.');
    }
  });
});
