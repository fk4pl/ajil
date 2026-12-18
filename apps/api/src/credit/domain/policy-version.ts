import { DomainError } from '../../shared/domain/domain-error';

/** The rule values an admin chooses for a new policy version. */
export interface PolicyValues {
  defaultPaymentTermDays: number;
  maxOverdueDaysBeforeHold: number;
  dueSoonReminderDays: number;
}

export interface PolicyVersionRef {
  version: number;
  effectiveFrom: Date;
}

/**
 * Number and start date of the next policy version. A policy change is never
 * retroactive: the new version cannot start in the past, nor before the
 * latest version (otherwise it would silently replace decisions already made
 * under that version). Existing invoices keep their due dates either way.
 */
export function nextPolicyVersion(
  latest: PolicyVersionRef | null,
  requestedFrom: Date | undefined,
  now: Date,
): PolicyVersionRef {
  const effectiveFrom = requestedFrom ?? now;
  if (effectiveFrom.getTime() < now.getTime()) {
    throw new DomainError(
      'POLICY_RETROACTIVE',
      'A new policy version cannot take effect in the past.',
    );
  }
  if (latest && effectiveFrom.getTime() < latest.effectiveFrom.getTime()) {
    throw new DomainError(
      'POLICY_ORDER',
      `The new version must start on or after version ${latest.version} ` +
        `(${latest.effectiveFrom.toISOString()}).`,
    );
  }
  return { version: (latest?.version ?? 0) + 1, effectiveFrom };
}
