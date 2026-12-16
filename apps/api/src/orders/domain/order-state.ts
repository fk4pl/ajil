// Pattern: State, see docs/DESIGN.md
//
// Each order status is a class. A state answers every possible action: it
// either returns the next state or refuses with IllegalOrderTransitionError.
// The default here is "refuse"; each concrete state overrides only the
// transitions it allows. This replaces a big switch on the status.
import type { OrderStatus } from '@prisma/client';
import { DomainError } from '../../shared/domain/domain-error';

export class IllegalOrderTransitionError extends DomainError {
  constructor(from: OrderStatus, action: string) {
    super('ILLEGAL_ORDER_TRANSITION', `An order that is ${from} cannot be ${action}.`, 409);
  }
}

export abstract class OrderState {
  abstract readonly status: OrderStatus;

  approve(): OrderState {
    throw new IllegalOrderTransitionError(this.status, 'approved');
  }

  reject(): OrderState {
    throw new IllegalOrderTransitionError(this.status, 'rejected');
  }

  cancel(): OrderState {
    throw new IllegalOrderTransitionError(this.status, 'cancelled');
  }

  deliver(): OrderState {
    throw new IllegalOrderTransitionError(this.status, 'delivered');
  }

  /** True when no further transition is possible. */
  isFinal(): boolean {
    return false;
  }
}
