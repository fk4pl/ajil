// Pattern: State, see docs/DESIGN.md
//
// Each return status is a class, the same way as the order lifecycle
// (orders/domain/order-state.ts). A state either returns the next state or
// refuses with IllegalReturnTransitionError; each concrete state overrides
// only the transitions it allows.
import type { ReturnStatus } from '@prisma/client';
import { DomainError } from '../../shared/domain/domain-error';

export class IllegalReturnTransitionError extends DomainError {
  constructor(from: ReturnStatus, action: string) {
    super('ILLEGAL_RETURN_TRANSITION', `A return that is ${from} cannot be ${action}.`, 409);
  }
}

export abstract class ReturnState {
  abstract readonly status: ReturnStatus;

  approve(): ReturnState {
    throw new IllegalReturnTransitionError(this.status, 'approved');
  }

  reject(): ReturnState {
    throw new IllegalReturnTransitionError(this.status, 'rejected');
  }

  receive(): ReturnState {
    throw new IllegalReturnTransitionError(this.status, 'received');
  }

  /** True when no further transition is possible. */
  isFinal(): boolean {
    return false;
  }
}
