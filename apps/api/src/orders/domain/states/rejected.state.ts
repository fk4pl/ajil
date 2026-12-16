// Pattern: State, see docs/DESIGN.md
import { OrderStatus } from '@prisma/client';
import { OrderState } from '../order-state';

/** Rejected by the supplier or by the credit check. Final state. */
export class RejectedState extends OrderState {
  readonly status = OrderStatus.REJECTED;

  override isFinal(): boolean {
    return true;
  }
}
