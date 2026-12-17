// Pattern: State, see docs/DESIGN.md
import { ReturnStatus } from '@prisma/client';
import { ReturnState } from '../return-state';

/** Rejected by the supplier. Its quantities can be requested again. Final state. */
export class ReturnRejectedState extends ReturnState {
  readonly status = ReturnStatus.REJECTED;

  override isFinal(): boolean {
    return true;
  }
}
