// Pattern: State, see docs/DESIGN.md
import { OrderStatus } from '@prisma/client';
import { OrderState } from '../order-state';

/** Delivered and invoiced. Corrections are made with returns, not by changing the order. Final state. */
export class DeliveredState extends OrderState {
  readonly status = OrderStatus.DELIVERED;

  override isFinal(): boolean {
    return true;
  }
}
