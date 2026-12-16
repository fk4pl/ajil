import { Inject, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import { assertCanAccessWorkshop } from '../common/auth/workshop-access';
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
import { InvoiceIssuedEvent } from '../shared/events/domain-events';
import type { TransactionClient } from '../shared/persistence/transaction-runner';
import { Invoice } from './domain/invoice';
import { nextInvoiceNumber } from './domain/invoice-number';
import type { InvoiceQueryDto } from './dto/invoice.dto';
import { toInvoiceView, type InvoiceView } from './invoice-view';
import { DELIVERY_REPOSITORY, type DeliveryRepository } from './repositories/delivery.repository';
import { INVOICE_REPOSITORY, type InvoiceRepository } from './repositories/invoice.repository';

/**
 * What the orders module hands over when an order is delivered. Defined here,
 * so invoicing does not depend on the orders module (no circular import).
 */
export interface DeliveredOrder {
  orderId: string;
  workshopId: string;
  lines: readonly { productId: string; quantity: number; unitPrice: Money; lineTotal: Money }[];
  deliveredAt: Date;
  deliveredById: string;
  note: string | null;
  /** The workshop's payment term at delivery time (from its credit account). */
  paymentTermDays: number;
}

/**
 * Use cases of invoicing. Issuing runs inside the caller's transaction, so the
 * delivery, the invoice and its ledger entry are saved together or not at all.
 */
@Injectable()
export class InvoicingService {
  constructor(
    @Inject(INVOICE_REPOSITORY) private readonly invoices: InvoiceRepository,
    @Inject(DELIVERY_REPOSITORY) private readonly deliveries: DeliveryRepository,
    @Inject(LEDGER_ENTRY_REPOSITORY) private readonly ledger: LedgerEntryRepository,
    private readonly ledgerEntries: LedgerEntryFactory,
    @Inject(AUDIT_LOG_REPOSITORY) private readonly audit: AuditLogRepository,
  ) {}

  /**
   * Delivery -> invoice -> INVOICE ledger entry (+amount), in the given transaction.
   * Returns the event; the caller publishes it after the transaction commits.
   */
  async issueForDelivery(
    order: DeliveredOrder,
    tx: TransactionClient,
  ): Promise<InvoiceIssuedEvent> {
    await this.deliveries.create(
      {
        orderId: order.orderId,
        deliveredAt: order.deliveredAt,
        deliveredById: order.deliveredById,
        note: order.note,
      },
      tx,
    );

    const number = nextInvoiceNumber(await this.invoices.findLatestNumber(tx));
    const amount = Money.sum(order.lines.map((line) => line.lineTotal));
    const dueDate = Invoice.dueDateFor(order.deliveredAt, order.paymentTermDays);
    const { id } = await this.invoices.create(
      {
        number,
        orderId: order.orderId,
        workshopId: order.workshopId,
        issueDate: order.deliveredAt,
        dueDate,
        amount,
        createdById: order.deliveredById,
        lines: order.lines,
      },
      tx,
    );

    // Pattern: Factory. The factory decides type, sign (+) and reference.
    const entry = this.ledgerEntries.invoice({
      workshopId: order.workshopId,
      referenceId: id,
      amount,
      createdById: order.deliveredById,
      description: `Invoice ${number}`,
      createdAt: order.deliveredAt,
    });
    await this.ledger.append(entry, tx);

    await this.audit.record(
      {
        actorId: order.deliveredById,
        action: 'INVOICE_ISSUED',
        entityType: 'Invoice',
        entityId: id,
        data: {
          number,
          orderId: order.orderId,
          amount: amount.toKurus(),
          dueDate: dueDate.toISOString(),
        },
      },
      tx,
    );

    return new InvoiceIssuedEvent(
      order.deliveredById,
      order.workshopId,
      id,
      number,
      amount.toKurus(),
      dueDate,
    );
  }

  /** Workshop users always get their own invoices; supplier users may filter by workshop. */
  async list(user: AuthUser, query: InvoiceQueryDto, now = new Date()): Promise<InvoiceView[]> {
    const workshopId = user.role === Role.WORKSHOP ? ownWorkshopId(user) : query.workshopId;
    const records = await this.invoices.findMany({ workshopId });
    const views = records.map((record) => toInvoiceView(record, now));
    return query.status ? views.filter((view) => view.status === query.status) : views;
  }

  async get(user: AuthUser, id: string, now = new Date()): Promise<InvoiceView> {
    const record = await this.invoices.findById(id);
    if (!record) throw new DomainError('INVOICE_NOT_FOUND', 'Invoice not found.', 404);
    assertCanAccessWorkshop(user, record.workshopId);
    return toInvoiceView(record, now);
  }
}

/** A workshop user without a workshop is a data error; never show all invoices. */
function ownWorkshopId(user: AuthUser): string {
  if (!user.workshopId) {
    throw new DomainError('NO_WORKSHOP', 'This user is not linked to a workshop.', 403);
  }
  return user.workshopId;
}
