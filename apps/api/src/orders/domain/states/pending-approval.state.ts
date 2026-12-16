// Pattern: State, see docs/DESIGN.md
import { OrderStatus } from '@prisma/client';
import { OrderState } from '../order-state';
import { ApprovedState } from './approved.state';
import { CancelledState } from './cancelled.state';
import { RejectedState } from './rejected.state';

/** A new order: the supplier may approve or reject it, the workshop may cancel it. */
export class PendingApprovalState extends OrderState {
  readonly status = OrderStatus.PENDING_APPROVAL;

  override approve(): OrderState {
    return new ApprovedState();
  }

  override reject(): OrderState {
    return new RejectedState();
  }

  override cancel(): OrderState {
    return new CancelledState();
  }
}
