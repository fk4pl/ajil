import { OrderStatus } from '@prisma/client';
import { OrderState } from '../order-state';
import { ApprovedState } from './approved.state';
import { CancelledState } from './cancelled.state';
import { DeliveredState } from './delivered.state';
import { PendingApprovalState } from './pending-approval.state';
import { RejectedState } from './rejected.state';

/** Turns the status stored in the database back into a state object. */
export function orderStateFor(status: OrderStatus): OrderState {
  switch (status) {
    case OrderStatus.PENDING_APPROVAL:
      return new PendingApprovalState();
    case OrderStatus.APPROVED:
      return new ApprovedState();
    case OrderStatus.DELIVERED:
      return new DeliveredState();
    case OrderStatus.REJECTED:
      return new RejectedState();
    case OrderStatus.CANCELLED:
      return new CancelledState();
  }
}
