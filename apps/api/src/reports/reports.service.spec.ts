import { OrderStatus, WorkshopStatus } from '@prisma/client';
import type {
  CreditAccountRepository,
  CreditAccountWithWorkshop,
} from '../credit/repositories/credit-account.repository';
import type {
  InvoiceForDisplay,
  InvoiceRepository,
} from '../invoicing/repositories/invoice.repository';
import type { LedgerEntryRepository } from '../ledger/repositories/ledger-entry.repository';
import type { OrderFilter, OrderRepository } from '../orders/repositories/order.repository';
import { ReportsService } from './reports.service';

const now = new Date('2026-12-18T07:00:00Z');

const account = (workshopId: string, name: string, creditLimit: number) =>
  ({
    id: `acc-${workshopId}`,
    workshopId,
    creditLimit,
    paymentTermDays: 30,
    updatedAt: now,
    workshop: { name, status: WorkshopStatus.ACTIVE },
  }) as CreditAccountWithWorkshop;

const invoice = (id: string, workshopId: string, dueDate: string, paid: number) =>
  ({
    id,
    number: id,
    workshopId,
    issueDate: new Date('2026-11-01T07:00:00Z'),
    dueDate: new Date(dueDate),
    amount: 100_000,
    allocations: [{ amount: paid }],
    returnCredits: [],
  }) as unknown as InvoiceForDisplay;

describe('ReportsService', () => {
  const balances: Record<string, number> = { near: 70_000, clean: -5_000, overdue: 40_000 };
  const approved: Record<string, number> = { near: 15_000, clean: 0, overdue: 0 };
  let orderFilters: OrderFilter[];
  let service: ReportsService;

  beforeEach(() => {
    orderFilters = [];
    service = new ReportsService(
      {
        findAll: async () => [
          account('near', 'Near Garage', 100_000),
          account('clean', 'Clean Garage', 100_000),
          account('overdue', 'Late Garage', 100_000),
        ],
      } as unknown as CreditAccountRepository,
      { balanceOf: async (id: string) => balances[id] } as unknown as LedgerEntryRepository,
      {
        sumApprovedNotDelivered: async (id: string) => approved[id],
        findMany: async (filter: OrderFilter) => {
          orderFilters.push(filter);
          return [{}, {}];
        },
      } as unknown as OrderRepository,
      {
        findMany: async () => [
          invoice('late', 'overdue', '2026-12-01T07:00:00Z', 60_000),
          invoice('paid-late', 'clean', '2026-12-01T07:00:00Z', 100_000),
          invoice('current', 'near', '2026-12-30T07:00:00Z', 30_000),
        ],
      } as unknown as InvoiceRepository,
    );
  });

  it('shows exposure and available credit per workshop like the credit check', async () => {
    const accounts = await service.creditAccounts();
    expect(accounts[0]).toMatchObject({
      workshopId: 'near',
      ledgerBalance: 70_000,
      approvedNotDelivered: 15_000,
      exposure: 85_000,
      available: 15_000,
      usagePercent: 85,
      nearLimit: true,
    });
    expect(accounts[1]).toMatchObject({
      workshopId: 'clean',
      available: 105_000,
      nearLimit: false,
    });
  });

  it('builds the dashboard figures from the ledger, the invoices and the orders', async () => {
    const dashboard = await service.dashboard(now);

    expect(dashboard).toMatchObject({
      date: '2026-12-18',
      totalReceivables: 110_000,
      totalAdvances: 5_000,
      overdueAmount: 40_000, // only the open part of the overdue invoice
      overdueInvoiceCount: 1,
      pendingApprovals: 2,
      nearLimitPercent: 80,
    });
    expect(dashboard.workshopsNearLimit.map((w) => w.workshopId)).toEqual(['near']);
    expect(orderFilters).toEqual([{ status: OrderStatus.PENDING_APPROVAL }]);
  });
});
