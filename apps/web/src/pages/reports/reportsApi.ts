import { api } from '../../api/client';

/** Amounts are integer kuruş. */
export interface CreditAccountOverview {
  workshopId: string;
  workshopName: string;
  workshopStatus: 'ACTIVE' | 'ON_HOLD' | 'BLOCKED';
  creditLimit: number;
  paymentTermDays: number;
  ledgerBalance: number;
  approvedNotDelivered: number;
  exposure: number;
  available: number;
  usagePercent: number;
  nearLimit: boolean;
}

export interface Dashboard {
  date: string;
  totalReceivables: number;
  totalAdvances: number;
  overdueAmount: number;
  overdueInvoiceCount: number;
  pendingApprovals: number;
  nearLimitPercent: number;
  workshopsNearLimit: CreditAccountOverview[];
}

export interface ReminderRunResult {
  date: string;
  policyVersion: number;
  dueSoonReminderDays: number;
  dueSoonInvoices: number;
  overdueInvoices: number;
  notificationsCreated: number;
}

export const reportsApi = {
  dashboard: () => api.get<Dashboard>('/reports/dashboard'),
  creditAccounts: () => api.get<CreditAccountOverview[]>('/reports/credit-accounts'),
  /** Admin only: runs the daily reminder job now (safe to repeat, no duplicates). */
  runReminders: () => api.post<ReminderRunResult>('/notifications/reminders/run'),
};
