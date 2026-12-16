// Pattern: State, see docs/DESIGN.md
import { OrderStatus } from '@prisma/client';
import { OrderState } from '../order-state';
import { DeliveredState } from './delivered.state';

/** Approved on credit: the only next step is delivery (Phase 2 records it). */
export class ApprovedState extends OrderState {
  readonly status = OrderStatus.APPROVED;

  override deliver(): OrderState {
    return new DeliveredState();
  }
}
