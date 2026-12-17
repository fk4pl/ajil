import { ReturnStatus } from '@prisma/client';
import { ReturnState } from '../return-state';
import { ReturnApprovedState } from './return-approved.state';
import { ReturnReceivedState } from './return-received.state';
import { ReturnRejectedState } from './return-rejected.state';
import { ReturnRequestedState } from './return-requested.state';

/** Turns the status stored in the database back into a state object. */
export function returnStateFor(status: ReturnStatus): ReturnState {
  switch (status) {
    case ReturnStatus.REQUESTED:
      return new ReturnRequestedState();
    case ReturnStatus.APPROVED:
      return new ReturnApprovedState();
    case ReturnStatus.REJECTED:
      return new ReturnRejectedState();
    case ReturnStatus.RECEIVED:
      return new ReturnReceivedState();
  }
}
