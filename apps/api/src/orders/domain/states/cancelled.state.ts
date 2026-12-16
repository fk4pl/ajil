// Pattern: State, see docs/DESIGN.md
import { OrderStatus } from '@prisma/client';
import { OrderState } from '../order-state';

/** Cancelled by the workshop before approval. Final state. */
export class CancelledState extends OrderState {
  readonly status = OrderStatus.CANCELLED;

  override isFinal(): boolean {
    return true;
  }
}
