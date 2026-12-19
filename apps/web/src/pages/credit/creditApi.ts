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
  oldPaymentTermDays: number;
  newPaymentTermDays: number;
  reason: string;
  changedByName: string;
  changedAt: string;
}

export interface CreditTermsInput {
  newLimit: number; // kuruş
  paymentTermDays: number;
  reason: string;
}

export const creditApi = {
  policies: () => api.get<CreditPolicy[]>('/credit/policies'),
  /** Admin only. Saves a new version; existing versions are never changed. */
  createPolicyVersion: (input: PolicyVersionInput) =>
    api.post<CreditPolicy>('/credit/policies', input),
  /** Admin only. Changes the limit and the payment term; later invoices use the new term. */
  changeTerms: (workshopId: string, input: CreditTermsInput) =>
    api.patch<CreditLimitChange>(`/credit/accounts/${workshopId}/limit`, input),
  limitHistory: (workshopId: string) =>
    api.get<CreditLimitChange[]>(`/credit/accounts/${workshopId}/limit-history`),
};
