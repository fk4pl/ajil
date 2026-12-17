import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Role, type ReturnStatus } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import { assertCanAccessWorkshop } from '../common/auth/workshop-access';
import { CreditApprovalService } from '../credit/credit-approval.service';
import {
  INVOICE_REPOSITORY,
  type InvoiceForDisplay,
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
import {
  DomainEvents,
  ReturnDecidedEvent,
  ReturnReceivedEvent,
} from '../shared/events/domain-events';
import {
  TRANSACTION_RUNNER,
  type TransactionClient,
  type TransactionRunner,
} from '../shared/persistence/transaction-runner';
import { ProductReturn, returnableQuantity } from './domain/product-return';
import type { RequestReturnDto, ReturnQueryDto } from './dto/return.dto';
import { RETURN_REPOSITORY, type ReturnRepository } from './repositories/return.repository';
import { ReturnCreditService, toAuditData } from './return-credit.service';
import { toReturnView, type ReturnableLineView, type ReturnView } from './return-view';

/**
 * Use cases of returns: request (workshop), approve, reject and receive
 * (supplier), list and read. Where the credit of a received return goes is
 * decided by ReturnCreditService.
 */
@Injectable()
export class ReturnService {
  constructor(
    @Inject(RETURN_REPOSITORY) private readonly returns: ReturnRepository,
    @Inject(INVOICE_REPOSITORY) private readonly invoices: InvoiceRepository,
    private readonly credit: CreditApprovalService,
    @Inject(LEDGER_ENTRY_REPOSITORY) private readonly ledger: LedgerEntryRepository,
    private readonly ledgerEntries: LedgerEntryFactory,
    private readonly returnCredits: ReturnCreditService,
    @Inject(TRANSACTION_RUNNER) private readonly transactions: TransactionRunner,
    @Inject(AUDIT_LOG_REPOSITORY) private readonly audit: AuditLogRepository,
    private readonly events: EventEmitter2,
  ) {}

  /**
   * One transaction: lock the workshop's credit account, read how much of
   * each invoice line is already returned, and save the request. The lock
   * makes two requests sent at the same moment run one after the other, so
   * together they can never return more than was invoiced.
   */
  async request(user: AuthUser, dto: RequestReturnDto): Promise<ReturnView> {
    const invoice = await this.loadInvoice(user, dto.invoiceId);

    const id = await this.transactions.run(async (tx) => {
      await this.credit.lockAccount(invoice.workshopId, tx);
      const returned = await this.returns.returnedQuantities(invoice.id, tx);
      const ret = ProductReturn.request({
        invoiceId: invoice.id,
        workshopId: invoice.workshopId,
        requestedById: user.id,
        reason: dto.reason,
        invoiceLines: invoice.lines.map((line) => ({
          id: line.id,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          alreadyReturned: returned.get(line.id) ?? 0,
        })),
        items: dto.lines,
      });
      await this.returns.create(ret, tx);
      await this.audit.record(
        {
          actorId: user.id,
          action: 'RETURN_REQUESTED',
          entityType: 'Return',
          entityId: ret.id,
          data: {
            invoiceId: invoice.id,
            amount: ret.totalAmount.toKurus(),
            lines: ret.lines.map((l) => ({ invoiceLineId: l.invoiceLineId, quantity: l.quantity })),
          },
        },
        tx,
      );
      return ret.id;
    });
    return this.get(user, id);
  }

  approve(user: AuthUser, id: string): Promise<ReturnView> {
    return this.decide(user, id, (ret) => ret.approve(user.id), 'RETURN_APPROVED');
  }

  reject(user: AuthUser, id: string, reason: string): Promise<ReturnView> {
    return this.decide(user, id, (ret) => ret.reject(user.id, reason), 'RETURN_REJECTED');
  }

  /**
   * The parts arrived. One transaction: lock the workshop's credit account
   * (the same row as approvals, deliveries and payments), move the return to
   * RECEIVED, append the RETURN_CREDIT ledger entry (−amount) and allocate
   * the credit: its own invoice first, then other open invoices (FIFO). What
   * is left is unused credit, applied on the next delivery.
   */
  async receive(user: AuthUser, id: string, now = new Date()): Promise<ReturnView> {
    const found = await this.returns.findById(id);
    if (!found) throw new DomainError('RETURN_NOT_FOUND', 'Return not found.', 404);

    const { ret, plan } = await this.transactions.run(async (tx) => {
      await this.credit.lockAccount(found.workshopId, tx);
      // Read again under the lock: another receipt may have committed meanwhile.
      const record = (await this.returns.findById(id, tx)) ?? found;
      const ret = ProductReturn.restore(record);
      const previous: ReturnStatus = ret.status;
      ret.receive(user.id, now); // throws unless APPROVED
      await this.returns.save(ret, previous, tx);

      // Pattern: Factory. The factory makes the entry a credit (−amount).
      const entry = this.ledgerEntries.returnCredit({
        workshopId: ret.workshopId,
        referenceId: ret.id,
        amount: ret.totalAmount,
        createdById: user.id,
        description: `Return credit (${found.invoice.number})`,
        createdAt: now,
      });
      await this.ledger.append(entry, tx);
      const plan = await this.returnCredits.allocateReceived(ret, tx);

      await this.audit.record(
        {
          actorId: user.id,
          action: 'RETURN_RECEIVED',
          entityType: 'Return',
          entityId: ret.id,
          data: {
            amount: ret.totalAmount.toKurus(),
            allocations: toAuditData(plan),
            unusedCredit: plan.remainder.toKurus(),
          },
        },
        tx,
      );
      return { ret, plan };
    });

    // Published only after the transaction has committed (Observer pattern).
    await this.events.emitAsync(
      DomainEvents.RETURN_RECEIVED,
      new ReturnReceivedEvent(
        user.id,
        ret.workshopId,
        ret.id,
        ret.invoiceId,
        found.invoice.number,
        ret.totalAmount.toKurus(),
        plan.remainder.toKurus(),
      ),
    );
    return this.get(user, id);
  }

  /** Workshop users always get their own returns; supplier users may filter. */
  async list(user: AuthUser, query: ReturnQueryDto): Promise<ReturnView[]> {
    const workshopId = user.role === Role.WORKSHOP ? ownWorkshopId(user) : query.workshopId;
    const records = await this.returns.findMany({ workshopId, status: query.status });
    return records.map(toReturnView);
  }

  async get(user: AuthUser, id: string, tx?: TransactionClient): Promise<ReturnView> {
    const record = await this.returns.findById(id, tx);
    if (!record) throw new DomainError('RETURN_NOT_FOUND', 'Return not found.', 404);
    assertCanAccessWorkshop(user, record.workshopId);
    return toReturnView(record);
  }

  /** The invoice's lines with how much of each can still be returned (for the request form). */
  async returnableLines(user: AuthUser, invoiceId: string): Promise<ReturnableLineView[]> {
    const invoice = await this.loadInvoice(user, invoiceId);
    const returned = await this.returns.returnedQuantities(invoice.id);
    return invoice.lines.map((line) => {
      const alreadyReturned = returned.get(line.id) ?? 0;
      return {
        invoiceLineId: line.id,
        sku: line.product.sku,
        name: line.product.name,
        unitPrice: line.unitPrice,
        invoiced: line.quantity,
        returned: alreadyReturned,
        returnable: returnableQuantity({ ...line, alreadyReturned }),
      };
    });
  }

  /**
   * Approve or reject: change the state (the State object refuses an illegal
   * transition), save it only if nobody changed it meanwhile, write the audit
   * record, and publish the event after the commit.
   */
  private async decide(
    user: AuthUser,
    id: string,
    change: (ret: ProductReturn) => void,
    action: 'RETURN_APPROVED' | 'RETURN_REJECTED',
  ): Promise<ReturnView> {
    const record = await this.returns.findById(id);
    if (!record) throw new DomainError('RETURN_NOT_FOUND', 'Return not found.', 404);
    const ret = ProductReturn.restore(record);
    const previous: ReturnStatus = ret.status;
    change(ret);

    await this.transactions.run(async (tx) => {
      await this.returns.save(ret, previous, tx);
      await this.audit.record(
        {
          actorId: user.id,
          action,
          entityType: 'Return',
          entityId: ret.id,
          data: { from: previous, to: ret.status, rejectionReason: ret.rejectionReason },
        },
        tx,
      );
    });

    await this.events.emitAsync(
      DomainEvents.RETURN_DECIDED,
      new ReturnDecidedEvent(
        user.id,
        ret.workshopId,
        ret.id,
        record.invoice.number,
        action === 'RETURN_APPROVED',
        ret.rejectionReason,
      ),
    );
    return this.get(user, id);
  }

  /** 404 if the invoice does not exist, 403 if it belongs to another workshop. */
  private async loadInvoice(user: AuthUser, invoiceId: string): Promise<InvoiceForDisplay> {
    const invoice = await this.invoices.findById(invoiceId);
    if (!invoice) throw new DomainError('INVOICE_NOT_FOUND', 'Invoice not found.', 404);
    assertCanAccessWorkshop(user, invoice.workshopId);
    return invoice;
  }
}

/** A workshop user without a workshop is a data error; never show all returns. */
function ownWorkshopId(user: AuthUser): string {
  if (!user.workshopId) {
    throw new DomainError('NO_WORKSHOP', 'This user is not linked to a workshop.', 403);
  }
  return user.workshopId;
}
