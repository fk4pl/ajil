import { Inject, Injectable } from '@nestjs/common';
import { OrderStatus, type WorkshopStatus } from '@prisma/client';
import {
  CREDIT_ACCOUNT_REPOSITORY,
  type CreditAccountRepository,
} from '../credit/repositories/credit-account.repository';
import {
  INVOICE_REPOSITORY,
  type InvoiceRepository,
} from '../invoicing/repositories/invoice.repository';
import {
  LEDGER_ENTRY_REPOSITORY,
  type LedgerEntryRepository,
} from '../ledger/repositories/ledger-entry.repository';
import { ORDER_REPOSITORY, type OrderRepository } from '../orders/repositories/order.repository';
import { businessDate } from '../shared/domain/business-calendar';
import { Money } from '../shared/domain/money';
import { creditUsage, NEAR_LIMIT_USAGE_PERCENT } from './domain/credit-usage';
import { balanceTotals, overdueSummary } from './domain/receivables';

/** One row of the "Workshops and credit" screen. Amounts are kuruş. */
export interface CreditAccountOverview {
  workshopId: string;
  workshopName: string;
  workshopStatus: WorkshopStatus;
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
  /** The Istanbul date the figures are for. */
  date: string;
  totalReceivables: number;
  totalAdvances: number;
  overdueAmount: number;
  overdueInvoiceCount: number;
  pendingApprovals: number;
  nearLimitPercent: number;
  workshopsNearLimit: CreditAccountOverview[];
}

/**
 * Read-only figures for the supplier. Nothing is calculated in SQL here: the
 * balance comes from the ledger (SUM of entries), invoice open amounts and
 * statuses from the Invoice domain class, and exposure uses the same formula
 * as the credit check. So the dashboard always agrees with the other screens.
 */
@Injectable()
export class ReportsService {
  constructor(
    @Inject(CREDIT_ACCOUNT_REPOSITORY) private readonly accounts: CreditAccountRepository,
    @Inject(LEDGER_ENTRY_REPOSITORY) private readonly ledger: LedgerEntryRepository,
    @Inject(ORDER_REPOSITORY) private readonly orders: OrderRepository,
    @Inject(INVOICE_REPOSITORY) private readonly invoices: InvoiceRepository,
  ) {}

  async creditAccounts(): Promise<CreditAccountOverview[]> {
    const accounts = await this.accounts.findAll();
    return Promise.all(
      accounts.map(async (account) => {
        const ledgerBalance = Money.fromKurus(await this.ledger.balanceOf(account.workshopId));
        const approvedNotDelivered = Money.fromKurus(
          await this.orders.sumApprovedNotDelivered(account.workshopId),
        );
        const usage = creditUsage({
          creditLimit: Money.fromKurus(account.creditLimit),
          ledgerBalance,
          approvedNotDelivered,
        });
        return {
          workshopId: account.workshopId,
          workshopName: account.workshop.name,
          workshopStatus: account.workshop.status,
          creditLimit: account.creditLimit,
          paymentTermDays: account.paymentTermDays,
          ledgerBalance: ledgerBalance.toKurus(),
          approvedNotDelivered: approvedNotDelivered.toKurus(),
          exposure: usage.exposure.toKurus(),
          available: usage.available.toKurus(),
          usagePercent: usage.usagePercent,
          nearLimit: usage.nearLimit,
        };
      }),
    );
  }

  async dashboard(now: Date = new Date()): Promise<Dashboard> {
    const [accounts, invoices, pending] = await Promise.all([
      this.creditAccounts(),
      this.invoices.findMany({}),
      this.orders.findMany({ status: OrderStatus.PENDING_APPROVAL }),
    ]);
    const totals = balanceTotals(accounts.map((a) => Money.fromKurus(a.ledgerBalance)));
    const overdue = overdueSummary(invoices, now);

    return {
      date: businessDate(now),
      totalReceivables: totals.receivables.toKurus(),
      totalAdvances: totals.advances.toKurus(),
      overdueAmount: overdue.overdueAmount.toKurus(),
      overdueInvoiceCount: overdue.overdueInvoiceCount,
      pendingApprovals: pending.length,
      nearLimitPercent: NEAR_LIMIT_USAGE_PERCENT,
      workshopsNearLimit: accounts
        .filter((a) => a.nearLimit)
        .sort((a, b) => b.usagePercent - a.usagePercent),
    };
  }
}
