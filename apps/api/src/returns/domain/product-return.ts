import { randomUUID } from 'node:crypto';
import type { ReturnStatus } from '@prisma/client';
import { DomainError } from '../../shared/domain/domain-error';
import { Money } from '../../shared/domain/money';
import { ReturnState } from './return-state';
import { returnStateFor } from './states/return-state-factory';
import { ReturnRequestedState } from './states/return-requested.state';

/** An invoice line as needed to request a return of it. */
export interface ReturnableInvoiceLine {
  id: string;
  quantity: number; // invoiced quantity
  unitPrice: number; // kuruş, price at invoice time
  /** Quantity already in returns that were not rejected (requested, approved or received). */
  alreadyReturned: number;
}

export interface ReturnLine {
  invoiceLineId: string;
  quantity: number;
  /** unitPrice × quantity: the credit this line gives when the return is received. */
  amount: Money;
}

/** Plain data used to rebuild a return from the database. */
export interface ReturnData {
  id: string;
  invoiceId: string;
  workshopId: string;
  status: ReturnStatus;
  reason: string;
  requestedById: string;
  createdAt: Date;
  decidedById: string | null;
  decidedAt: Date | null;
  rejectionReason: string | null;
  receivedById: string | null;
  receivedAt: Date | null;
  lines: { invoiceLineId: string; quantity: number; amount: number }[];
}

/** Returnable quantity = invoiced quantity − quantity already returned. */
export function returnableQuantity(line: ReturnableInvoiceLine): number {
  return Math.max(0, line.quantity - line.alreadyReturned);
}

/**
 * A return of parts from one invoice ("ProductReturn" because `Return` is the
 * Prisma model name). Its status changes only through approve(), reject() and
 * receive(), and each asks the current State object whether that is legal.
 */
export class ProductReturn {
  private constructor(
    readonly id: string,
    readonly invoiceId: string,
    readonly workshopId: string,
    readonly reason: string,
    readonly requestedById: string,
    readonly createdAt: Date,
    readonly lines: readonly ReturnLine[],
    private state: ReturnState,
    private _decidedById: string | null = null,
    private _decidedAt: Date | null = null,
    private _rejectionReason: string | null = null,
    private _receivedById: string | null = null,
    private _receivedAt: Date | null = null,
  ) {}

  /**
   * Creates a new return request. Each line must belong to the invoice and
   * ask for no more than its returnable quantity; the amount uses the price
   * on the invoice, not today's catalogue price.
   */
  static request(input: {
    invoiceId: string;
    workshopId: string;
    requestedById: string;
    reason: string;
    invoiceLines: readonly ReturnableInvoiceLine[];
    items: readonly { invoiceLineId: string; quantity: number }[];
  }): ProductReturn {
    if (input.reason.trim().length === 0) {
      throw new DomainError('REASON_REQUIRED', 'A reason for the return is required.');
    }
    if (input.items.length === 0) {
      throw new DomainError('EMPTY_RETURN', 'A return must contain at least one line.');
    }
    const seen = new Set<string>();
    const lines = input.items.map((item) => {
      if (seen.has(item.invoiceLineId)) {
        throw new DomainError('DUPLICATE_RETURN_LINE', 'An invoice line appears more than once.');
      }
      seen.add(item.invoiceLineId);
      const invoiceLine = input.invoiceLines.find((line) => line.id === item.invoiceLineId);
      if (!invoiceLine) {
        throw new DomainError('INVOICE_LINE_NOT_FOUND', 'The line is not on this invoice.');
      }
      if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
        throw new DomainError('INVALID_QUANTITY', 'Quantity must be a positive whole number.');
      }
      const returnable = returnableQuantity(invoiceLine);
      if (item.quantity > returnable) {
        throw new DomainError(
          'RETURN_QUANTITY_EXCEEDED',
          `Only ${returnable} of ${invoiceLine.quantity} can still be returned for this line, ` +
            `${item.quantity} requested.`,
        );
      }
      return {
        invoiceLineId: item.invoiceLineId,
        quantity: item.quantity,
        amount: Money.fromKurus(invoiceLine.unitPrice).multiply(item.quantity),
      };
    });
    return new ProductReturn(
      randomUUID(),
      input.invoiceId,
      input.workshopId,
      input.reason.trim(),
      input.requestedById,
      new Date(),
      lines,
      new ReturnRequestedState(),
    );
  }

  /** Rebuilds a return loaded from the database. */
  static restore(data: ReturnData): ProductReturn {
    return new ProductReturn(
      data.id,
      data.invoiceId,
      data.workshopId,
      data.reason,
      data.requestedById,
      data.createdAt,
      data.lines.map((line) => ({
        invoiceLineId: line.invoiceLineId,
        quantity: line.quantity,
        amount: Money.fromKurus(line.amount),
      })),
      returnStateFor(data.status),
      data.decidedById,
      data.decidedAt,
      data.rejectionReason,
      data.receivedById,
      data.receivedAt,
    );
  }

  get status(): ReturnStatus {
    return this.state.status;
  }

  /** The credit the workshop gets when the parts are received. */
  get totalAmount(): Money {
    return Money.sum(this.lines.map((line) => line.amount));
  }

  get decidedById(): string | null {
    return this._decidedById;
  }

  get decidedAt(): Date | null {
    return this._decidedAt;
  }

  get rejectionReason(): string | null {
    return this._rejectionReason;
  }

  get receivedById(): string | null {
    return this._receivedById;
  }

  get receivedAt(): Date | null {
    return this._receivedAt;
  }

  approve(by: string, at: Date = new Date()): void {
    this.state = this.state.approve(); // throws unless REQUESTED
    this._decidedById = by;
    this._decidedAt = at;
  }

  reject(by: string, reason: string, at: Date = new Date()): void {
    if (reason.trim().length === 0) {
      throw new DomainError('REASON_REQUIRED', 'A rejection reason is required.');
    }
    this.state = this.state.reject(); // throws unless REQUESTED
    this._decidedById = by;
    this._decidedAt = at;
    this._rejectionReason = reason.trim();
  }

  receive(by: string, at: Date = new Date()): void {
    this.state = this.state.receive(); // throws unless APPROVED
    this._receivedById = by;
    this._receivedAt = at;
  }
}
