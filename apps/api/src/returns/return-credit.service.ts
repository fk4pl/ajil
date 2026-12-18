import { Inject, Injectable } from '@nestjs/common';
import {
  INVOICE_REPOSITORY,
  type InvoiceRepository,
} from '../invoicing/repositories/invoice.repository';
import { afterPlan, toOpenInvoices } from '../payments/domain/open-invoices';
import {
  PAYMENT_ALLOCATION_STRATEGY,
  type AllocationPlan,
  type OpenInvoice,
  type PaymentAllocationStrategy,
} from '../payments/domain/payment-allocation-strategy';
import {
  AUDIT_LOG_REPOSITORY,
  type AuditLogRepository,
} from '../shared/audit/audit-log.repository';
import type { Money } from '../shared/domain/money';
import type { TransactionClient } from '../shared/persistence/transaction-runner';
import { planReturnCredit, unusedReturnCredit } from './domain/return-credit';
import { RETURN_REPOSITORY, type ReturnRepository } from './repositories/return.repository';

/**
 * Applies return credit to invoices by appending ReturnCreditAllocation rows.
 * No ledger entry is written here: the RETURN_CREDIT entry was added once,
 * when the parts were received; only the invoices' open amounts change.
 *
 * Both methods run in the caller's transaction, which must already hold the
 * workshop's credit account lock (ReturnService.receive, OrderService.deliver).
 */
@Injectable()
export class ReturnCreditService {
  constructor(
    @Inject(RETURN_REPOSITORY) private readonly returns: ReturnRepository,
    @Inject(INVOICE_REPOSITORY) private readonly invoices: InvoiceRepository,
    @Inject(PAYMENT_ALLOCATION_STRATEGY) private readonly allocation: PaymentAllocationStrategy,
    @Inject(AUDIT_LOG_REPOSITORY) private readonly audit: AuditLogRepository,
  ) {}

  /**
   * The credit of a return that has just been received: its own invoice
   * first, then the workshop's other open invoices (FIFO). The remainder
   * stays on the return as unused credit.
   */
  async allocateReceived(
    ret: { id: string; invoiceId: string; workshopId: string; totalAmount: Money },
    tx: TransactionClient,
  ): Promise<AllocationPlan> {
    const open = await this.openInvoices(ret.workshopId, tx);
    const plan = planReturnCredit(ret.totalAmount, ret.invoiceId, open, this.allocation);
    await this.returns.addCreditAllocations(ret.id, plan.allocations, tx);
    return plan;
  }

  /**
   * Spends the unused credit of earlier returns (oldest receipt first) on the
   * workshop's open invoices. Called on delivery, right after the new invoice
   * is issued, like PaymentService.applyAdvances, so a workshop with return
   * credit never sees the new invoice as unpaid or overdue.
   */
  async applyToOpenInvoices(
    workshopId: string,
    actorId: string,
    tx: TransactionClient,
  ): Promise<void> {
    const withCredit = (await this.returns.findReceivedByWorkshop(workshopId, tx)).filter((ret) =>
      unusedReturnCredit(ret).isPositive(),
    );
    if (withCredit.length === 0) return;

    let open = await this.openInvoices(workshopId, tx);
    for (const ret of withCredit) {
      if (!open.some((invoice) => invoice.openAmount.isPositive())) break;
      const plan = this.allocation.allocate(unusedReturnCredit(ret), open);
      if (plan.allocations.length === 0) continue;

      await this.returns.addCreditAllocations(ret.id, plan.allocations, tx);
      await this.audit.record(
        {
          actorId,
          action: 'RETURN_CREDIT_APPLIED',
          entityType: 'Return',
          entityId: ret.id,
          data: { allocations: toAuditData(plan), unusedCredit: plan.remainder.toKurus() },
        },
        tx,
      );
      open = afterPlan(open, plan);
    }
  }

  private async openInvoices(workshopId: string, tx: TransactionClient): Promise<OpenInvoice[]> {
    return toOpenInvoices(await this.invoices.findByWorkshop(workshopId, tx));
  }
}

export function toAuditData(plan: AllocationPlan) {
  return plan.allocations.map((a) => ({ invoiceId: a.invoiceId, amount: a.amount.toKurus() }));
}
