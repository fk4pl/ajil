import { ForbiddenException } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { LedgerEntryType, ReturnStatus, Role } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import type { CreditApprovalService } from '../credit/credit-approval.service';
import type {
  InvoiceForDisplay,
  InvoiceRepository,
} from '../invoicing/repositories/invoice.repository';
import { LedgerEntryFactory } from '../ledger/domain/ledger-entry-factory';
import type { LedgerEntryDraft } from '../ledger/domain/ledger-entry-draft';
import type { LedgerEntryRepository } from '../ledger/repositories/ledger-entry.repository';
import { FifoAllocationStrategy } from '../payments/domain/fifo-allocation.strategy';
import type { AuditLogRepository, AuditRecord } from '../shared/audit/audit-log.repository';
import {
  DomainEvents,
  ReturnDecidedEvent,
  ReturnReceivedEvent,
} from '../shared/events/domain-events';
import type {
  TransactionClient,
  TransactionRunner,
} from '../shared/persistence/transaction-runner';
import { IllegalReturnTransitionError } from './domain/return-state';
import { FakeReturns, invoiceForDisplay } from './testing/fake-returns';
import { ReturnCreditService } from './return-credit.service';
import { ReturnService } from './return.service';

const tx = { name: 'tx' } as unknown as TransactionClient;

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

describe('ReturnService', () => {
  let returns: FakeReturns;
  let invoice: InvoiceForDisplay;
  let other: InvoiceForDisplay;
  let entries: LedgerEntryDraft[];
  let audit: AuditRecord[];
  let locked: string[];
  let emitted: [string, unknown][];
  let service: ReturnService;
  let returnCredits: ReturnCreditService;

  beforeEach(() => {
    // Invoice with line l1: 4 x 1,450 and line l2: 5 x 300 (kuruş).
    invoice = invoiceForDisplay('inv1', 'w1', [
      { id: 'l1', quantity: 4, unitPrice: 1_450 },
      { id: 'l2', quantity: 5, unitPrice: 300 },
    ]);
    // A second invoice of the same workshop, 2,000 open, due later.
    other = invoiceForDisplay('inv2', 'w1', [{ id: 'm1', quantity: 1, unitPrice: 2_000 }], {
      dueDate: new Date('2026-12-20'),
    });
    const invoiceRows = [invoice, other];
    returns = new FakeReturns(invoiceRows);
    entries = [];
    audit = [];
    locked = [];
    emitted = [];
    const invoices = {
      findById: async (id: string) => invoiceRows.find((i) => i.id === id) ?? null,
      findByWorkshop: async (workshopId: string) =>
        invoiceRows.filter((i) => i.workshopId === workshopId),
    } as unknown as InvoiceRepository;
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

    returnCredits = new ReturnCreditService(
      returns,
      invoices,
      new FifoAllocationStrategy(),
      auditRepo,
    );
    service = new ReturnService(
      returns,
      invoices,
      credit,
      ledger,
      new LedgerEntryFactory(),
      returnCredits,
      transactions,
      auditRepo,
      events,
    );
  });

  const request = (quantity: number, user = workshopUser, invoiceLineId = 'l1') =>
    service.request(user, {
      invoiceId: 'inv1',
      reason: 'Wrong part',
      lines: [{ invoiceLineId, quantity }],
    });

  describe('requesting a return', () => {
    it('saves a REQUESTED return priced at the invoice price, under the account lock', async () => {
      const view = await request(2);
      expect(view).toMatchObject({ status: ReturnStatus.REQUESTED, totalAmount: 2_900 });
      expect(locked).toEqual(['w1']);
      expect(audit[0]).toMatchObject({ action: 'RETURN_REQUESTED', actorId: 'u1' });
    });

    it('counts pending requests, so two requests cannot return more than was invoiced', async () => {
      await request(3);
      await expect(request(2)).rejects.toMatchObject({
        code: 'RETURN_QUANTITY_EXCEEDED',
        statusCode: 422,
      });
    });

    it('frees the quantity of a rejected request', async () => {
      const first = await request(4);
      await service.reject(staff, first.id, 'Parts were used');
      await expect(request(4)).resolves.toMatchObject({ status: ReturnStatus.REQUESTED });
    });

    it("returns 403 for another workshop's invoice and 404 for an unknown invoice", async () => {
      await expect(request(1, otherWorkshopUser)).rejects.toThrow(ForbiddenException);
      await expect(
        service.request(workshopUser, { invoiceId: 'nope', reason: 'x', lines: [] }),
      ).rejects.toMatchObject({ statusCode: 404 });
    });

    it('shows the returnable quantity per invoice line', async () => {
      await request(1);
      const lines = await service.returnableLines(workshopUser, 'inv1');
      expect(lines.map((l) => [l.invoiceLineId, l.invoiced, l.returned, l.returnable])).toEqual([
        ['l1', 4, 1, 3],
        ['l2', 5, 0, 5],
      ]);
    });
  });

  describe('approving and rejecting', () => {
    it('approves a request, records who decided and publishes ReturnDecided', async () => {
      const { id } = await request(1);
      const view = await service.approve(staff, id);
      expect(view).toMatchObject({ status: ReturnStatus.APPROVED, decidedById: 's1' });
      expect(audit.at(-1)).toMatchObject({ action: 'RETURN_APPROVED', entityId: id });
      const [name, event] = emitted[0];
      expect(name).toBe(DomainEvents.RETURN_DECIDED);
      expect(event).toBeInstanceOf(ReturnDecidedEvent);
      expect(event).toMatchObject({ approved: true, workshopId: 'w1' });
    });

    it('rejects a request with a reason', async () => {
      const { id } = await request(1);
      const view = await service.reject(staff, id, 'Parts were used');
      expect(view).toMatchObject({
        status: ReturnStatus.REJECTED,
        rejectionReason: 'Parts were used',
      });
      expect(emitted[0][1]).toMatchObject({ approved: false, rejectionReason: 'Parts were used' });
    });

    it('refuses an illegal transition (approving a rejected return) and saves nothing', async () => {
      const { id } = await request(1);
      await service.reject(staff, id, 'No');
      await expect(service.approve(staff, id)).rejects.toThrow(IllegalReturnTransitionError);
      expect((await service.get(staff, id)).status).toBe(ReturnStatus.REJECTED);
    });

    it('returns 404 for an unknown return', async () => {
      await expect(service.approve(staff, 'nope')).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe('receiving a return', () => {
    /** Requests and approves a return of `quantity` x line l1 (1,450 each). */
    const approved = async (quantity: number) => {
      const { id } = await request(quantity);
      await service.approve(staff, id);
      emitted = [];
      return id;
    };
    const allocations = async (id: string) =>
      (await service.get(staff, id)).allocations.map((a) => [a.invoiceId, a.amount]);

    it('appends a negative RETURN_CREDIT entry and credits its own open invoice', async () => {
      const id = await approved(2);
      const view = await service.receive(staff, id);

      expect(view).toMatchObject({ status: ReturnStatus.RECEIVED, receivedById: 's1' });
      expect(entries).toHaveLength(1);
      expect(entries[0].type).toBe(LedgerEntryType.RETURN_CREDIT);
      expect(entries[0].amount.toKurus()).toBe(-2_900);
      expect(await allocations(id)).toEqual([['inv1', 2_900]]);
      expect(view).toMatchObject({ appliedCredit: 2_900, unusedCredit: 0 });
      expect(locked.at(-1)).toBe('w1');
      expect(audit.at(-1)).toMatchObject({ action: 'RETURN_RECEIVED', entityId: id });
    });

    it('on a paid invoice, applies the credit to another open invoice and keeps the rest', async () => {
      invoice.allocations.push({
        id: 'pa',
        paymentId: 'p',
        invoiceId: 'inv1',
        amount: invoice.amount, // fully paid
        createdAt: new Date(),
      });
      const id = await approved(3); // 4,350 credit; inv2 has 2,000 open

      const view = await service.receive(staff, id);

      expect(await allocations(id)).toEqual([['inv2', 2_000]]);
      expect(view).toMatchObject({ appliedCredit: 2_000, unusedCredit: 2_350 });
      const [name, event] = emitted[0];
      expect(name).toBe(DomainEvents.RETURN_RECEIVED);
      expect(event).toBeInstanceOf(ReturnReceivedEvent);
      expect(event).toMatchObject({ creditAmount: 4_350, unusedCredit: 2_350 });
    });

    it('refuses to receive a return that was not approved (409) and writes no ledger entry', async () => {
      const { id } = await request(1);
      await expect(service.receive(staff, id)).rejects.toThrow(IllegalReturnTransitionError);
      expect(entries).toHaveLength(0);
    });
  });

  describe('applying unused return credit on delivery', () => {
    it('spends unused credit on a new open invoice without a ledger entry', async () => {
      // Both invoices paid, so the whole return becomes unused credit.
      for (const inv of [invoice, other]) {
        inv.allocations.push({
          id: `pa-${inv.id}`,
          paymentId: 'p',
          invoiceId: inv.id,
          amount: inv.amount,
          createdAt: new Date(),
        });
      }
      const { id } = await request(1);
      await service.approve(staff, id);
      await service.receive(staff, id);
      expect((await service.get(staff, id)).unusedCredit).toBe(1_450);

      // A new invoice arrives (as on delivery): 1,000 open.
      other.allocations.length = 0;
      other.amount = 1_000;
      entries = [];
      await returnCredits.applyToOpenInvoices('w1', 's1', tx);

      const view = await service.get(staff, id);
      expect(view).toMatchObject({ appliedCredit: 1_000, unusedCredit: 450 });
      expect(entries).toHaveLength(0);
      expect(audit.at(-1)).toMatchObject({ action: 'RETURN_CREDIT_APPLIED', entityId: id });
    });

    it('does nothing when there is no unused credit', async () => {
      const before = audit.length;
      await returnCredits.applyToOpenInvoices('w1', 's1', tx);
      expect(audit).toHaveLength(before);
    });
  });

  describe('reading returns', () => {
    it('gives a workshop user only its own returns and 403 for another workshop', async () => {
      const { id } = await request(1);
      expect(await service.list(workshopUser, { workshopId: 'w2' })).toHaveLength(1);
      expect(await service.list(otherWorkshopUser, {})).toHaveLength(0);
      await expect(service.get(otherWorkshopUser, id)).rejects.toThrow(ForbiddenException);
    });
  });
});
