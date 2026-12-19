import { randomUUID } from 'node:crypto';
import type { OrderStatus } from '@prisma/client';
import type { CreditCheckSnapshot } from '../../credit/domain/credit-check-result';
import { DomainError } from '../../shared/domain/domain-error';
import { Money } from '../../shared/domain/money';
import { OrderState } from './order-state';
import { orderStateFor } from './states/order-state-factory';
import { PendingApprovalState } from './states/pending-approval.state';

export interface OrderLine {
  productId: string;
  quantity: number;
  /** Price at order time; later price changes do not affect the order. */
  unitPrice: Money;
  lineTotal: Money;
}

/** A product as needed to place an order. */
export interface OrderableProduct {
  id: string;
  name: string;
  unitPrice: number; // kuruş
  active: boolean;
}

/** Who decided, when, and the credit check values at that moment. */
export interface OrderDecision {
  decidedById: string;
  decidedAt: Date;
  snapshot: CreditCheckSnapshot;
  policyVersion: number;
}

/** Plain data used to rebuild an Order from the database. */
export interface OrderData {
  id: string;
  workshopId: string;
  status: OrderStatus;
  createdById: string;
  createdAt: Date;
  lines: { productId: string; quantity: number; unitPrice: number; lineTotal: number }[];
  decidedById: string | null;
  decidedAt: Date | null;
  rejectionReason: string | null;
  cancelledAt: Date | null;
  creditCheckSnapshot: CreditCheckSnapshot | null;
  policyVersion: number | null;
}

/**
 * Order aggregate. Its status changes only through the methods below, and
 * each method asks the current State object whether the transition is legal.
 */
export class Order {
  private constructor(
    readonly id: string,
    readonly workshopId: string,
    readonly createdById: string,
    readonly createdAt: Date,
    readonly lines: readonly OrderLine[],
    private state: OrderState,
    private _decision: OrderDecision | null = null,
    private _rejectionReason: string | null = null,
    private _cancelledAt: Date | null = null,
  ) {}

  /** Creates a new order with prices taken from the products at this moment. */
  static place(input: {
    workshopId: string;
    createdById: string;
    items: { product: OrderableProduct; quantity: number }[];
  }): Order {
    if (input.items.length === 0) {
      throw new DomainError('EMPTY_ORDER', 'An order must contain at least one product.');
    }
    const seen = new Set<string>();
    const lines = input.items.map(({ product, quantity }) => {
      if (seen.has(product.id)) {
        throw new DomainError(
          'DUPLICATE_PRODUCT',
          `Product "${product.name}" appears more than once.`,
        );
      }
      seen.add(product.id);
      if (!product.active) {
        throw new DomainError('PRODUCT_INACTIVE', `Product "${product.name}" is no longer sold.`);
      }
      if (!Number.isSafeInteger(quantity) || quantity <= 0) {
        throw new DomainError('INVALID_QUANTITY', 'Quantity must be a positive whole number.');
      }
      const unitPrice = Money.fromKurus(product.unitPrice);
      return {
        productId: product.id,
        quantity,
        unitPrice,
        lineTotal: unitPrice.multiply(quantity),
      };
    });
    const order = new Order(
      randomUUID(),
      input.workshopId,
      input.createdById,
      new Date(),
      lines,
      new PendingApprovalState(),
    );
    if (!order.totalAmount.isStorable()) {
      throw new DomainError(
        'ORDER_TOO_LARGE',
        'The order total is too large; split it into smaller orders.',
      );
    }
    return order;
  }

  /** Rebuilds an order loaded from the database. */
  static restore(data: OrderData): Order {
    const decision =
      data.decidedById && data.decidedAt && data.creditCheckSnapshot && data.policyVersion !== null
        ? {
            decidedById: data.decidedById,
            decidedAt: data.decidedAt,
            snapshot: data.creditCheckSnapshot,
            policyVersion: data.policyVersion,
          }
        : null;
    const lines = data.lines.map((line) => ({
      productId: line.productId,
      quantity: line.quantity,
      unitPrice: Money.fromKurus(line.unitPrice),
      lineTotal: Money.fromKurus(line.lineTotal),
    }));
    return new Order(
      data.id,
      data.workshopId,
      data.createdById,
      data.createdAt,
      lines,
      orderStateFor(data.status),
      decision,
      data.rejectionReason,
      data.cancelledAt,
    );
  }

  get status(): OrderStatus {
    return this.state.status;
  }

  get totalAmount(): Money {
    return Money.sum(this.lines.map((line) => line.lineTotal));
  }

  get decision(): OrderDecision | null {
    return this._decision;
  }

  get rejectionReason(): string | null {
    return this._rejectionReason;
  }

  get cancelledAt(): Date | null {
    return this._cancelledAt;
  }

  approve(decision: OrderDecision): void {
    this.state = this.state.approve(); // throws if the current state does not allow it
    this._decision = decision;
  }

  reject(reason: string, decision: OrderDecision): void {
    if (reason.trim().length === 0) {
      throw new DomainError('REASON_REQUIRED', 'A rejection reason is required.');
    }
    this.state = this.state.reject();
    this._decision = decision;
    this._rejectionReason = reason.trim();
  }

  cancel(at: Date = new Date()): void {
    this.state = this.state.cancel();
    this._cancelledAt = at;
  }

  /**
   * Called when the delivery is recorded (Phase 2). The delivery date may be
   * entered afterwards, but it cannot be in the future or before the approval.
   */
  markDelivered(at: Date = new Date(), now: Date = new Date()): void {
    const next = this.state.deliver(); // throws unless APPROVED
    if (at.getTime() > now.getTime()) {
      throw new DomainError('INVALID_DELIVERY_DATE', 'The delivery date cannot be in the future.');
    }
    if (this._decision && at.getTime() < this._decision.decidedAt.getTime()) {
      throw new DomainError(
        'INVALID_DELIVERY_DATE',
        'The delivery date cannot be before the order was approved.',
      );
    }
    this.state = next;
  }
}
