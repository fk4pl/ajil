import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Role } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import { assertCanAccessWorkshop } from '../common/auth/workshop-access';
import { CreditApprovalService } from '../credit/credit-approval.service';
import { Invoice } from '../invoicing/domain/invoice';
import {
  INVOICE_REPOSITORY,
  type InvoiceRepository,
} from '../invoicing/repositories/invoice.repository';
import { LedgerEntryFactory } from '../ledger/domain/ledger-entry-factory';
import {
  LEDGER_ENTRY_REPOSITORY,
  type LedgerEntryRepository,
} from '../ledger/repositories/ledger-entry.repository';
import {
  AUDIT_LOG_REPOSITORY,
  type AuditLogRepository,
} from '../shared/audit/audit-log.repository';
import { DomainError } from '../shared/domain/domain-error';
import { Money } from '../shared/domain/money';
import { DomainEvents, PaymentRecordedEvent } from '../shared/events/domain-events';
import {
  TRANSACTION_RUNNER,
  type TransactionClient,
  type TransactionRunner,
} from '../shared/persistence/transaction-runner';
import {
  PAYMENT_ALLOCATION_STRATEGY,
  type AllocationPlan,
  type OpenInvoice,
  type PaymentAllocationStrategy,
} from './domain/payment-allocation-strategy';
import { unallocatedAmount } from './domain/payment-balance';
import type { PaymentQueryDto, RecordPaymentDto } from './dto/payment.dto';
import { toPaymentView, type PaymentView } from './payment-view';
import { PAYMENT_REPOSITORY, type PaymentRepository } from './repositories/payment.repository';
import {
  WORKSHOP_LOOKUP,
  type WorkshopLookup,
  type WorkshopSummary,
} from './repositories/workshop-lookup.repository';

/**
 * Use cases of payments: record a payment (supplier), list and read payments,
 * and apply a workshop's advance to newly issued invoices. How the money is
 * spread over invoices is decided by the injected allocation strategy.
 */
@Injectable()
export class PaymentService {
  constructor(
    @Inject(PAYMENT_REPOSITORY) private readonly payments: PaymentRepository,
    @Inject(INVOICE_REPOSITORY) private readonly invoices: InvoiceRepository,
    @Inject(WORKSHOP_LOOKUP) private readonly workshops: WorkshopLookup,
    @Inject(PAYMENT_ALLOCATION_STRATEGY) private readonly allocation: PaymentAllocationStrategy,
    @Inject(LEDGER_ENTRY_REPOSITORY) private readonly ledger: LedgerEntryRepository,
    private readonly ledgerEntries: LedgerEntryFactory,
    private readonly credit: CreditApprovalService,
    @Inject(TRANSACTION_RUNNER) private readonly transactions: TransactionRunner,
    @Inject(AUDIT_LOG_REPOSITORY) private readonly audit: AuditLogRepository,
    private readonly events: EventEmitter2,
  ) {}

  /**
   * One transaction: lock the workshop's credit account (the same row as order
   * approval and delivery, so two payments for one workshop run one after the
   * other and can never pay the same invoice twice), allocate the amount to the
   * open invoices, save the payment with its allocations, append the PAYMENT
   * ledger entry (−amount) and the audit record.
   */
  async record(user: AuthUser, dto: RecordPaymentDto, now = new Date()): Promise<PaymentView> {
    const receivedAt = dto.receivedAt ?? now;
    if (receivedAt.getTime() > now.getTime()) {
      throw new DomainError('INVALID_PAYMENT_DATE', 'The payment date cannot be in the future.');
    }
    const amount = Money.fromKurus(dto.amount);
    if (!(await this.workshops.findById(dto.workshopId))) {
      throw new DomainError('WORKSHOP_NOT_FOUND', 'Workshop not found.', 404);
    }

    const { id, plan } = await this.transactions.run(async (tx) => {
      await this.credit.lockAccount(dto.workshopId, tx);
      const plan = this.allocation.allocate(amount, await this.openInvoices(dto.workshopId, tx));
      const { id } = await this.payments.create(
        {
          workshopId: dto.workshopId,
          amount,
          method: dto.method,
          reference: dto.reference || null,
          receivedAt,
          recordedById: user.id,
          allocations: plan.allocations,
        },
        tx,
      );

      // Pattern: Factory. The factory makes the entry a credit (−amount).
      const entry = this.ledgerEntries.payment({
        workshopId: dto.workshopId,
        referenceId: id,
        amount,
        createdById: user.id,
        description: dto.reference ? `Payment (${dto.reference})` : `Payment (${dto.method})`,
        createdAt: receivedAt,
      });
      await this.ledger.append(entry, tx);

      await this.audit.record(
        {
          actorId: user.id,
          action: 'PAYMENT_RECORDED',
          entityType: 'Payment',
          entityId: id,
          data: {
            amount: amount.toKurus(),
            method: dto.method,
            allocations: toAuditData(plan),
            unallocated: plan.remainder.toKurus(),
          },
        },
        tx,
      );
      return { id, plan };
    });

    // Published only after the transaction has committed (Observer pattern).
    await this.events.emitAsync(
      DomainEvents.PAYMENT_RECORDED,
      new PaymentRecordedEvent(
        user.id,
        dto.workshopId,
        id,
        amount.toKurus(),
        plan.remainder.toKurus(),
      ),
    );
    return this.get(user, id);
  }

  /**
   * Spends the workshop's advance (unallocated parts of earlier payments,
   * oldest payment first) on its open invoices, by appending new allocation
   * rows. No ledger entry: the money was credited when it was received; only
   * the invoices' open amounts change.
   *
   * Runs in the caller's transaction, which must already hold the workshop's
   * credit account lock (OrderService.deliver calls it right after issuing the
   * invoice), so the invoice and the use of the advance are saved together.
   */
  async applyAdvances(workshopId: string, actorId: string, tx: TransactionClient): Promise<void> {
    const withAdvance = (await this.payments.findByWorkshop(workshopId, tx)).filter((payment) =>
      unallocatedAmount(payment).isPositive(),
    );
    if (withAdvance.length === 0) return;

    let open = await this.openInvoices(workshopId, tx);
    for (const payment of withAdvance) {
      if (!open.some((invoice) => invoice.openAmount.isPositive())) break;
      const plan = this.allocation.allocate(unallocatedAmount(payment), open);
      if (plan.allocations.length === 0) continue;

      await this.payments.addAllocations(payment.id, plan.allocations, tx);
      await this.audit.record(
        {
          actorId,
          action: 'ADVANCE_APPLIED',
          entityType: 'Payment',
          entityId: payment.id,
          data: { allocations: toAuditData(plan), unallocated: plan.remainder.toKurus() },
        },
        tx,
      );
      open = afterPlan(open, plan);
    }
  }

  /** Workshop users always get their own payments; supplier users may filter by workshop. */
  async list(user: AuthUser, query: PaymentQueryDto): Promise<PaymentView[]> {
    const workshopId = user.role === Role.WORKSHOP ? ownWorkshopId(user) : query.workshopId;
    const records = await this.payments.findMany({ workshopId });
    return records.map(toPaymentView);
  }

  async get(user: AuthUser, id: string): Promise<PaymentView> {
    const record = await this.payments.findById(id);
    if (!record) throw new DomainError('PAYMENT_NOT_FOUND', 'Payment not found.', 404);
    assertCanAccessWorkshop(user, record.workshopId);
    return toPaymentView(record);
  }

  /** For the workshop drop-down of the payment form (supplier only). */
  listWorkshops(): Promise<WorkshopSummary[]> {
    return this.workshops.findAll();
  }

  /** The workshop's invoices with their current open amount (derived, see Invoice). */
  private async openInvoices(workshopId: string, tx: TransactionClient): Promise<OpenInvoice[]> {
    const records = await this.invoices.findByWorkshop(workshopId, tx);
    return records.map((record) => ({
      invoiceId: record.id,
      number: record.number,
      issueDate: record.issueDate,
      dueDate: record.dueDate,
      openAmount: Invoice.from(record).openAmount,
    }));
  }
}

/** The open invoices after a plan was applied, for the next payment's advance. */
function afterPlan(open: OpenInvoice[], plan: AllocationPlan): OpenInvoice[] {
  return open.map((invoice) => {
    const paid = plan.allocations.find((a) => a.invoiceId === invoice.invoiceId);
    return paid ? { ...invoice, openAmount: invoice.openAmount.subtract(paid.amount) } : invoice;
  });
}

function toAuditData(plan: AllocationPlan) {
  return plan.allocations.map((a) => ({ invoiceId: a.invoiceId, amount: a.amount.toKurus() }));
}

/** A workshop user without a workshop is a data error; never show all payments. */
function ownWorkshopId(user: AuthUser): string {
  if (!user.workshopId) {
    throw new DomainError('NO_WORKSHOP', 'This user is not linked to a workshop.', 403);
  }
  return user.workshopId;
}
