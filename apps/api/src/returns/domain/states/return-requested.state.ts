// Pattern: State, see docs/DESIGN.md
import { ReturnStatus } from '@prisma/client';
import { ReturnState } from '../return-state';
import { ReturnApprovedState } from './return-approved.state';
import { ReturnRejectedState } from './return-rejected.state';

/** Requested by the workshop: the supplier approves or rejects it. */
export class ReturnRequestedState extends ReturnState {
  readonly status = ReturnStatus.REQUESTED;

  override approve(): ReturnState {
    return new ReturnApprovedState();
  }

  override reject(): ReturnState {
    return new ReturnRejectedState();
  }
}
