import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { OrderStatus, Role } from '@prisma/client';
import {
  PRODUCT_REPOSITORY,
  type ProductRepository,
} from '../catalog/repositories/product.repository';
import type { AuthUser } from '../common/auth/auth-user';
import { assertCanAccessWorkshop } from '../common/auth/workshop-access';
import { CreditApprovalService, type CreditPreview } from '../credit/credit-approval.service';
import type { CreditCheckSnapshot } from '../credit/domain/credit-check-result';
import {
  AUDIT_LOG_REPOSITORY,
  type AuditLogRepository,
} from '../shared/audit/audit-log.repository';
import { InvoicingService } from '../invoicing/invoicing.service';
import { PaymentService } from '../payments/payment.service';
import { ReturnCreditService } from '../returns/return-credit.service';
import { DomainError } from '../shared/domain/domain-error';
import { Money } from '../shared/domain/money';
import {
  DomainEvents,
  OrderApprovedEvent,
  OrderRejectedEvent,
} from '../shared/events/domain-events';
import {
  TRANSACTION_RUNNER,
  type TransactionClient,
  type TransactionRunner,
} from '../shared/persistence/transaction-runner';
import { Order } from './domain/order';
import { DeliverOrderDto, OrderQueryDto, PlaceOrderDto } from './dto/order.dto';
import { toDomain, toOrderView, type OrderView } from './order-view';
import { ORDER_REPOSITORY, type OrderRepository } from './repositories/order.repository';

/**
 * Use cases of the order lifecycle: place, list, cancel (workshop) and
 * approve / reject / deliver (supplier). Business rules live in the Order class (State
 * pattern) and in the credit rules (Strategy pattern); this service only
 * loads data, defines the transaction and records who did what.
 */
@Injectable()
export class OrderService {
  constructor(
    @Inject(ORDER_REPOSITORY) private readonly orders: OrderRepository,
    @Inject(PRODUCT_REPOSITORY) private readonly products: ProductRepository,
    private readonly credit: CreditApprovalService,
    @Inject(TRANSACTION_RUNNER) private readonly transactions: TransactionRunner,
    @Inject(AUDIT_LOG_REPOSITORY) private readonly audit: AuditLogRepository,
    private readonly events: EventEmitter2,
    private readonly invoicing: InvoicingService,
    private readonly payments: PaymentService,
    private readonly returnCredits: ReturnCreditService,
  ) {}

  async place(user: AuthUser, dto: PlaceOrderDto): Promise<OrderView> {
    const workshopId = ownWorkshopId(user);
    const products = await this.products.findByIds(dto.lines.map((line) => line.productId));
    const items = dto.lines.map((line) => {
      const product = products.find((p) => p.id === line.productId);
      if (!product) {
        throw new DomainError(
          'PRODUCT_NOT_FOUND',
          `Product ${line.productId} does not exist.`,
          404,
        );
      }
      return { product, quantity: line.quantity };
    });

    const order = Order.place({ workshopId, createdById: user.id, items });
    await this.transactions.run(async (tx) => {
      await this.orders.create(order, tx);
      await this.audit.record(
        {
          actorId: user.id,
          action: 'ORDER_PLACED',
          entityType: 'Order',
          entityId: order.id,
          data: { totalAmount: order.totalAmount.toKurus() },
        },
        tx,
      );
    });
    return this.view(order.id);
  }

  /** Workshop users always get their own orders; supplier users may filter. */
  async list(user: AuthUser, query: OrderQueryDto): Promise<OrderView[]> {
    const workshopId = user.role === Role.WORKSHOP ? ownWorkshopId(user) : query.workshopId;
    const records = await this.orders.findMany({ workshopId, status: query.status });
    return records.map(toOrderView);
  }

  async get(user: AuthUser, id: string): Promise<OrderView> {
    const record = await this.findOrThrow(id);
    assertCanAccessWorkshop(user, record.workshopId);
    return toOrderView(record);
  }

  /** The workshop can cancel its own order while it is still pending. */
  async cancel(user: AuthUser, id: string): Promise<OrderView> {
    const record = await this.findOrThrow(id);
    assertCanAccessWorkshop(user, record.workshopId);
    const order = toDomain(record);
    const previousStatus = order.status;
    order.cancel(); // State pattern: throws 409 unless PENDING_APPROVAL

    await this.transactions.run(async (tx) => {
      await this.orders.save(order, previousStatus, tx);
      await this.audit.record(
        { actorId: user.id, action: 'ORDER_CANCELLED', entityType: 'Order', entityId: id },
        tx,
      );
    });
    return this.view(id);
  }

  /** Limit, exposure and available credit shown on the cart page (a preview only). */
  async creditPreview(user: AuthUser): Promise<CreditPreview> {
    const workshopId = ownWorkshopId(user);
    const undelivered = await this.orders.sumApprovedNotDelivered(workshopId);
    return this.credit.preview(workshopId, Money.fromKurus(undelivered));
  }

  /** Runs the credit rules without deciding (no lock, nothing saved). */
  async creditCheck(id: string): Promise<CreditCheckSnapshot> {
    const record = await this.findOrThrow(id);
    const undelivered = await this.orders.sumApprovedNotDelivered(record.workshopId);
    const result = await this.credit.check({
      workshopId: record.workshopId,
      orderTotal: Money.fromKurus(record.totalAmount),
      approvedNotDelivered: Money.fromKurus(undelivered),
    });
    return result.toSnapshot();
  }

  /** Approves the order if every credit rule passes; otherwise rejects it with the rule's reason. */
  approve(user: AuthUser, id: string): Promise<OrderView> {
    return this.decide(user, id, null);
  }

  /** Manual rejection by the supplier. The credit snapshot is still stored for the record. */
  reject(user: AuthUser, id: string, reason: string): Promise<OrderView> {
    return this.decide(user, id, reason);
  }

  /**
   * One transaction: lock the workshop's credit account row (SELECT ... FOR UPDATE),
   * re-read the order, run the credit check, change the state and save. A second
   * approval for the same workshop waits at the lock until this one commits, so
   * it sees this order as APPROVED and counts it in the exposure.
   */
  private async decide(
    user: AuthUser,
    id: string,
    manualReason: string | null,
  ): Promise<OrderView> {
    const { workshopId } = await this.findOrThrow(id);

    const order = await this.transactions.run(async (tx) => {
      await this.credit.lockAccount(workshopId, tx);
      const order = toDomain(await this.findOrThrow(id, tx)); // fresh read after the lock
      const previousStatus = order.status;

      const result = await this.credit.check(
        {
          workshopId,
          orderTotal: order.totalAmount,
          approvedNotDelivered: Money.fromKurus(
            await this.orders.sumApprovedNotDelivered(workshopId, tx),
          ),
        },
        tx,
      );
      const decision = {
        decidedById: user.id,
        decidedAt: result.checkedAt,
        snapshot: result.toSnapshot(),
        policyVersion: result.policyVersion,
      };

      if (manualReason !== null) order.reject(manualReason, decision);
      else if (result.approved) order.approve(decision);
      else order.reject(result.rejectionReason ?? 'Credit check failed.', decision);

      await this.orders.save(order, previousStatus, tx);
      await this.recordDecision(user, order, manualReason !== null, tx);
      return order;
    });

    // Published only after the transaction has committed (Observer pattern).
    this.publishDecision(user, order);
    return this.view(id);
  }

  /**
   * Records the delivery of an approved order. One transaction: lock the credit
   * account (approvals of the same workshop wait, and we read its payment term),
   * move the order to DELIVERED (State pattern: 409 unless APPROVED), then let
   * invoicing create the delivery, the invoice and its INVOICE ledger entry.
   * If the workshop has an advance (unallocated payments), it is applied to the
   * new invoice in the same transaction: the invoice and the use of the advance
   * are saved together or not at all (D-31: why this is not an Observer).
   * Unused return credit (a return received on an already paid invoice) is
   * applied right after it, in the same way (D-35).
   * The exposure does not change: the order leaves "approved, not delivered"
   * and the same amount enters the ledger balance.
   */
  async deliver(user: AuthUser, id: string, dto: DeliverOrderDto): Promise<OrderView> {
    const { workshopId } = await this.findOrThrow(id);
    const deliveredAt = dto.deliveredAt ?? new Date();

    const event = await this.transactions.run(async (tx) => {
      const account = await this.credit.lockAccount(workshopId, tx);
      const order = toDomain(await this.findOrThrow(id, tx)); // fresh read after the lock
      const previousStatus = order.status;
      order.markDelivered(deliveredAt);
      await this.orders.save(order, previousStatus, tx);

      const issued = await this.invoicing.issueForDelivery(
        {
          orderId: order.id,
          workshopId,
          lines: order.lines,
          deliveredAt,
          deliveredById: user.id,
          note: dto.note || null,
          paymentTermDays: account.paymentTermDays,
        },
        tx,
      );
      await this.payments.applyAdvances(workshopId, user.id, tx);
      await this.returnCredits.applyToOpenInvoices(workshopId, user.id, tx);
      await this.audit.record(
        {
          actorId: user.id,
          action: 'ORDER_DELIVERED',
          entityType: 'Order',
          entityId: id,
          data: { deliveredAt: deliveredAt.toISOString(), invoiceId: issued.invoiceId },
        },
        tx,
      );
      return issued;
    });

    // Published only after the transaction has committed (Observer pattern).
    // emitAsync waits for the listeners, which handle their own errors.
    await this.events.emitAsync(DomainEvents.INVOICE_ISSUED, event);
    return this.view(id);
  }

  private recordDecision(user: AuthUser, order: Order, manual: boolean, tx: TransactionClient) {
    const approved = order.status === OrderStatus.APPROVED;
    return this.audit.record(
      {
        actorId: user.id,
        action: approved ? 'ORDER_APPROVED' : 'ORDER_REJECTED',
        entityType: 'Order',
        entityId: order.id,
        data: {
          totalAmount: order.totalAmount.toKurus(),
          rejectionReason: order.rejectionReason,
          rejectedBy: approved ? null : manual ? 'SUPPLIER' : 'CREDIT_CHECK',
          policyVersion: order.decision?.policyVersion ?? null,
        },
      },
      tx,
    );
  }

  private publishDecision(user: AuthUser, order: Order): void {
    if (order.status === OrderStatus.APPROVED) {
      this.events.emit(
        DomainEvents.ORDER_APPROVED,
        new OrderApprovedEvent(user.id, order.workshopId, order.id, order.totalAmount.toKurus()),
      );
    } else {
      this.events.emit(
        DomainEvents.ORDER_REJECTED,
        new OrderRejectedEvent(user.id, order.workshopId, order.id, order.rejectionReason ?? ''),
      );
    }
  }

  private async view(id: string): Promise<OrderView> {
    return toOrderView(await this.findOrThrow(id));
  }

  private async findOrThrow(id: string, tx?: TransactionClient) {
    const record = await this.orders.findById(id, tx);
    if (!record) throw new DomainError('ORDER_NOT_FOUND', 'Order not found.', 404);
    return record;
  }
}

/** The workshop of a WORKSHOP user; supplier users have none. */
function ownWorkshopId(user: AuthUser): string {
  if (user.role !== Role.WORKSHOP || !user.workshopId) {
    throw new ForbiddenException('Only a workshop user can do this.');
  }
  return user.workshopId;
}
