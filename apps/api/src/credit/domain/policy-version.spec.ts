import { DomainError } from '../../shared/domain/domain-error';
import { nextPolicyVersion } from './policy-version';

const now = new Date('2026-12-18T07:00:00Z');
const v1 = { version: 1, effectiveFrom: new Date('2026-06-01T00:00:00Z') };

describe('Next credit policy version', () => {
  it('numbers the new version after the latest one and starts it now by default', () => {
    expect(nextPolicyVersion(v1, undefined, now)).toEqual({ version: 2, effectiveFrom: now });
  });

  it('accepts a start date in the future', () => {
    const from = new Date('2027-01-01T00:00:00Z');
    expect(nextPolicyVersion(v1, from, now)).toEqual({ version: 2, effectiveFrom: from });
  });

  it('starts at version 1 when there is no policy yet', () => {
    expect(nextPolicyVersion(null, undefined, now).version).toBe(1);
  });

  it('rejects a version that would take effect in the past (no retroactive change)', () => {
    const past = new Date('2026-12-01T00:00:00Z');
    expect(() => nextPolicyVersion(v1, past, now)).toThrow(
      expect.objectContaining({ code: 'POLICY_RETROACTIVE' }),
    );
  });

  it('rejects a version that starts before an already scheduled later version', () => {
    const scheduled = { version: 3, effectiveFrom: new Date('2027-02-01T00:00:00Z') };
    const from = new Date('2027-01-01T00:00:00Z');
    expect(() => nextPolicyVersion(scheduled, from, now)).toThrow(DomainError);
  });
});
