import { ReturnStatus } from '@prisma/client';
import { IllegalReturnTransitionError, ReturnState } from './return-state';
import { returnStateFor } from './states/return-state-factory';

type Action = 'approve' | 'reject' | 'receive';
const ACTIONS: Action[] = ['approve', 'reject', 'receive'];

/** The legal transitions of the return lifecycle (see docs/uml/state-return.puml). */
const LEGAL: Record<ReturnStatus, Partial<Record<Action, ReturnStatus>>> = {
  REQUESTED: { approve: ReturnStatus.APPROVED, reject: ReturnStatus.REJECTED },
  APPROVED: { receive: ReturnStatus.RECEIVED },
  REJECTED: {},
  RECEIVED: {},
};

describe('Return states (State pattern)', () => {
  for (const from of Object.values(ReturnStatus)) {
    describe(`from ${from}`, () => {
      for (const action of ACTIONS) {
        const to = LEGAL[from][action];
        if (to) {
          it(`${action} moves the return to ${to}`, () => {
            const next: ReturnState = returnStateFor(from)[action]();
            expect(next.status).toBe(to);
          });
        } else {
          it(`${action} is an illegal transition (409)`, () => {
            expect(() => returnStateFor(from)[action]()).toThrow(IllegalReturnTransitionError);
          });
        }
      }
    });
  }

  it('marks only REJECTED and RECEIVED as final', () => {
    const finals = Object.values(ReturnStatus).filter((s) => returnStateFor(s).isFinal());
    expect(finals.sort()).toEqual([ReturnStatus.RECEIVED, ReturnStatus.REJECTED]);
  });
});
