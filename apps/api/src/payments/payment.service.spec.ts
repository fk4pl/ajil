import { ForbiddenException } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { LedgerEntryType, PaymentMethod, Role } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import type { CreditApprovalService } from '../credit/credit-approval.service';
import type {
  InvoiceRepository,
  InvoiceWithDetails,
} from '../invoicing/repositories/invoice.repository';
import { LedgerEntryFactory } from '../ledger/domain/ledger-entry-factory';
import type { LedgerEntryDraft } from '../ledger/domain/ledger-entry-draft';
import type { LedgerEntryRepository } from '../ledger/repositories/ledger-entry.repository';
import type { AuditLogRepository, AuditRecord } from '../shared/audit/audit-log.repository';
import { DomainError } from '../shared/domain/domain-error';
import { DomainEvents, PaymentRecordedEvent } from '../shared/events/domain-events';
import type {
  TransactionClient,
  TransactionRunner,
} from '../shared/persistence/transaction-runner';
import { FifoAllocationStrategy } from './domain/fifo-allocation.strategy';
import { PaymentService } from './payment.service';
import type {
  NewAllocation,
  NewPayment,
  PaymentForDisplay,
  PaymentRepository,
} from './repositories/payment.repository';
import type { WorkshopLookup } from './repositories/workshop-lookup.repository';

const tx = { name: 'tx' } as unknown as TransactionClient;
const now = new Date('2026-12-16T10:00:00Z');
const day = (n: number) => new Date(Date.UTC(2026, 10, n));

/** Keeps payments in memory, in the shape the Prisma repository returns. */
class FakePayments implements PaymentRepository {
  rows: PaymentForDisplay[] = [];
  txSeen: (TransactionClient | undefined)[] = [];

  async findById(id: string) {
    return this.rows.find((p) => p.id === id) ?? null;
  }
  async findMany(filter: { workshopId?: string }) {
    return this.rows.filter((p) => !filter.workshopId || p.workshopId === filter.workshopId);
  }
  async findByWorkshop(workshopId: string, t?: TransactionClient) {
    this.txSeen.push(t);
    return this.rows.filter((p) => p.workshopId === workshopId);
  }
  async create(payment: NewPayment, t?: TransactionClient) {
    this.txSeen.push(t);
    const id = `pay-${this.rows.length + 1}`;
    this.rows.push({
      id,
      workshopId: payment.workshopId,
      amount: payment.amount.toKurus(),
      method: payment.method,
      reference: payment.reference,
      receivedAt: payment.receivedAt,
      recordedById: payment.recordedById,
      createdAt: now,
      workshop: { name: 'Garage' },
      allocations: [],
    });
    await this.addAllocations(id, payment.allocations, t);
    return { id };
  }
  async addAllocations(
    paymentId: string,
    allocations: readonly NewAllocation[],
    t?: TransactionClient,
  ) {
    this.txSeen.push(t);
    const payment = this.rows.find((p) => p.id === paymentId)!;
    for (const a of allocations) {
      payment.allocations.push({
        id: `alloc-${payment.allocations.length}`,
        paymentId,
        invoiceId: a.invoiceId,
        amount: a.amount.toKurus(),
        createdAt: now,
        invoice: { number: a.invoiceId.toUpperCase() },
      });
    }
  }

  /** An earlier payment with an unused part (advance). */
  seed(id: string, workshopId: string, amount: number, allocated: number, receivedAt: Date) {
    this.rows.push({
      id,
      workshopId,
      amount,
      method: PaymentMethod.CASH,
      reference: null,
      receivedAt,
      recordedById: 's1',
      createdAt: receivedAt,
      workshop: { name: 'Garage' },
      allocations: allocated
        ? [
            {
              id: `${id}-a`,
              paymentId: id,
              invoiceId: 'old',
              amount: allocated,
              createdAt: receivedAt,
              invoice: { number: 'OLD' },
            },
          ]
        : [],
    });
  }
}

/** An invoice row with what has already been paid on it. */
function invoiceRow(id: string, dueDay: number, amount: number, paid = 0): InvoiceWithDetails {
  return {
    id,
    number: id.toUpperCase(),
    orderId: `o-${id}`,
    workshopId: 'w1',
    issueDate: day(dueDay - 30 > 0 ? dueDay - 30 : 1),
    dueDate: day(dueDay),
    amount,
    createdById: 's1',
    createdAt: day(1),
    lines: [],
    allocations: paid
      ? [{ id: `${id}-p`, paymentId: 'x', invoiceId: id, amount: paid, createdAt: day(1) }]
      : [],
    returnCredits: [],
  } as InvoiceWithDetails;
}

const staff: AuthUser = {
  id: 's1',
  email: 's@x',
  name: 'S',
  role: Role.SUPPLIER_STAFF,
  workshopId: null,
};
const workshopUser: AuthUser = {
  id: 'u1',
  email: 'w@x',
  name: 'W',
  role: Role.WORKSHOP,
  workshopId: 'w1',
};
const otherWorkshopUser: AuthUser = { ...workshopUser, id: 'u2', workshopId: 'w2' };

describe('PaymentService', () => {
  let payments: FakePayments;
  let invoiceRows: InvoiceWithDetails[];
  let entries: LedgerEntryDraft[];
  let audit: AuditRecord[];
  let locked: string[];
  let emitted: [string, unknown][];
  let service: PaymentService;

  beforeEach(() => {
    payments = new FakePayments();
    invoiceRows = [];
    entries = [];
    audit = [];
    locked = [];
    emitted = [];
    const invoices = { findByWorkshop: async () => invoiceRows } as unknown as InvoiceRepository;
    const workshops: WorkshopLookup = {
      findAll: async () => [{ id: 'w1', name: 'Garage' }],
      findById: async (id) => (id === 'w1' || id === 'w2' ? { id, name: 'Garage' } : null),
    };
    const ledger = {
      append: async (e: LedgerEntryDraft) => void entries.push(e),
    } as unknown as LedgerEntryRepository;
    const credit = {
      lockAccount: async (workshopId: string) => void locked.push(workshopId),
    } as unknown as CreditApprovalService;
    const transactions: TransactionRunner = { run: (work) => work(tx) };
    const auditRepo: AuditLogRepository = { record: async (r) => void audit.push(r) };
    const events = {
      emitAsync: async (name: string, event: unknown) => (emitted.push([name, event]), []),
    } as unknown as EventEmitter2;

    service = new PaymentService(
      payments,
      invoices,
      workshops,
      new FifoAllocationStrategy(),
      ledger,
      new LedgerEntryFactory(),
      credit,
      transactions,
      auditRepo,
      events,
    );
  });

  const record = (amount: number, extra: object = {}) =>
    service.record(
      staff,
      {
        workshopId: 'w1',
        amount,
        method: PaymentMethod.BANK_TRANSFER,
        reference: 'TR-1',
        ...extra,
      },
      now,
    );

  describe('recording a payment', () => {
    it('allocates FIFO, appends a negative PAYMENT entry and locks the credit account', async () => {
      invoiceRows = [invoiceRow('inv-b', 20, 4_000), invoiceRow('inv-a', 10, 3_000, 1_000)];

      const view = await record(5_000);

      expect(locked).toEqual(['w1']);
      expect(view.allocations.map((a) => [a.invoiceId, a.amount])).toEqual([
        ['inv-a', 2_000],
        ['inv-b', 3_000],
      ]);
      expect(view.unallocatedAmount).toBe(0);
      expect(entries).toHaveLength(1);
      expect(entries[0].type).toBe(LedgerEntryType.PAYMENT);
      expect(entries[0].amount.toKurus()).toBe(-5_000);
      expect(entries[0].referenceId).toBe(view.id);
      expect(audit.map((a) => a.action)).toEqual(['PAYMENT_RECORDED']);
    });

    it('keeps an overpayment as advance and reports it in the PaymentRecorded event', async () => {
      invoiceRows = [invoiceRow('inv-a', 10, 3_000)];

      const view = await record(10_000);

      expect(view.allocatedAmount).toBe(3_000);
      expect(view.unallocatedAmount).toBe(7_000);
      expect(emitted).toHaveLength(1);
      const [name, event] = emitted[0] as [string, PaymentRecordedEvent];
      expect(name).toBe(DomainEvents.PAYMENT_RECORDED);
      expect(event.amount).toBe(10_000);
      expect(event.unallocatedAmount).toBe(7_000);
      expect(event.workshopId).toBe('w1');
    });

    it('runs every repository call in the same transaction', async () => {
      invoiceRows = [invoiceRow('inv-a', 10, 3_000)];
      await record(1_000);
      expect(payments.txSeen.every((t) => t === tx)).toBe(true);
    });

    it('refuses a payment date in the future and saves nothing', async () => {
      await expect(record(1_000, { receivedAt: new Date('2026-12-17T00:00:00Z') })).rejects.toThrow(
        DomainError,
      );
      expect(payments.rows).toHaveLength(0);
      expect(entries).toHaveLength(0);
    });

    it('returns 404 for an unknown workshop', async () => {
      await expect(record(1_000, { workshopId: 'nope' })).rejects.toMatchObject({
        code: 'WORKSHOP_NOT_FOUND',
        statusCode: 404,
      });
      expect(entries).toHaveLength(0);
    });
  });

  describe('applying advances to a new invoice', () => {
    it('allocates unused parts of earlier payments, oldest payment first, without a ledger entry', async () => {
      payments.seed('p-old', 'w1', 3_000, 2_000, day(1)); // 1,000 unused
      payments.seed('p-new', 'w1', 5_000, 0, day(5)); // 5,000 unused
      invoiceRows = [invoiceRow('inv-new', 25, 4_000)];

      await service.applyAdvances('w1', 's1', tx);

      const [old, recent] = payments.rows;
      expect(old.allocations.slice(1).map((a) => [a.invoiceId, a.amount])).toEqual([
        ['inv-new', 1_000],
      ]);
      expect(recent.allocations.map((a) => [a.invoiceId, a.amount])).toEqual([['inv-new', 3_000]]);
      expect(entries).toHaveLength(0);
      expect(audit.map((a) => a.action)).toEqual(['ADVANCE_APPLIED', 'ADVANCE_APPLIED']);
      expect(payments.txSeen.every((t) => t === tx)).toBe(true);
    });

    it('does nothing when the workshop has no advance', async () => {
      payments.seed('p1', 'w1', 2_000, 2_000, day(1));
      invoiceRows = [invoiceRow('inv-new', 25, 4_000)];

      await service.applyAdvances('w1', 's1', tx);

      expect(payments.rows[0].allocations).toHaveLength(1);
      expect(audit).toHaveLength(0);
    });

    it('keeps the advance when there is no open invoice', async () => {
      payments.seed('p1', 'w1', 2_000, 0, day(1));
      invoiceRows = [invoiceRow('inv-paid', 25, 4_000, 4_000)];

      await service.applyAdvances('w1', 's1', tx);

      expect(payments.rows[0].allocations).toHaveLength(0);
    });
  });

  describe('reading payments', () => {
    beforeEach(() => {
      payments.seed('p1', 'w1', 2_000, 0, day(1));
      payments.seed('p2', 'w2', 3_000, 0, day(2));
    });

    it('gives a workshop user only their own payments, whatever filter they send', async () => {
      const list = await service.list(workshopUser, { workshopId: 'w2' });
      expect(list.map((p) => p.id)).toEqual(['p1']);
    });

    it('lets supplier users filter by workshop', async () => {
      const list = await service.list(staff, { workshopId: 'w2' });
      expect(list.map((p) => p.id)).toEqual(['p2']);
    });

    it("forbids a workshop user from reading another workshop's payment", async () => {
      await expect(service.get(otherWorkshopUser, 'p1')).rejects.toThrow(ForbiddenException);
    });

    it('returns 404 for an unknown payment', async () => {
      await expect(service.get(staff, 'nope')).rejects.toMatchObject({ statusCode: 404 });
    });
  });
});
