import { api } from '../../api/client';

export interface CreditPolicy {
  id: string;
  version: number;
  effectiveFrom: string;
  defaultPaymentTermDays: number;
  maxOverdueDaysBeforeHold: number;
  dueSoonReminderDays: number;
  createdByName: string;
  createdAt: string;
  /** The version in force right now. */
  active: boolean;
}

export interface PolicyVersionInput {
  defaultPaymentTermDays: number;
  maxOverdueDaysBeforeHold: number;
  dueSoonReminderDays: number;
  /** ISO date-time; omitted = now. */
  effectiveFrom?: string;
}

/** Amounts are integer kuruş. */
export interface CreditLimitChange {
  id: string;
  workshopId: string;
  oldLimit: number;
  newLimit: number;
  reason: string;
  changedByName: string;
  changedAt: string;
}

export const creditApi = {
  policies: () => api.get<CreditPolicy[]>('/credit/policies'),
  /** Admin only. Saves a new version; existing versions are never changed. */
  createPolicyVersion: (input: PolicyVersionInput) =>
    api.post<CreditPolicy>('/credit/policies', input),
  /** Admin only. */
  changeLimit: (workshopId: string, newLimit: number, reason: string) =>
    api.patch<CreditLimitChange>(`/credit/accounts/${workshopId}/limit`, { newLimit, reason }),
  limitHistory: (workshopId: string) =>
    api.get<CreditLimitChange[]>(`/credit/accounts/${workshopId}/limit-history`),
};
