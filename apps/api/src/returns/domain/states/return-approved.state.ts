// Pattern: State, see docs/DESIGN.md
import { ReturnStatus } from '@prisma/client';
import { ReturnState } from '../return-state';
import { ReturnReceivedState } from './return-received.state';

/** Approved: the workshop sends the parts back; the supplier records the receipt. */
export class ReturnApprovedState extends ReturnState {
  readonly status = ReturnStatus.APPROVED;

  override receive(): ReturnState {
    return new ReturnReceivedState();
  }
}
