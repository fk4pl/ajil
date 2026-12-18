// Pattern: State, see docs/DESIGN.md
import { ReturnStatus } from '@prisma/client';
import { ReturnState } from '../return-state';

/** The parts arrived and the workshop was credited. Final state. */
export class ReturnReceivedState extends ReturnState {
  readonly status = ReturnStatus.RECEIVED;

  override isFinal(): boolean {
    return true;
  }
}
