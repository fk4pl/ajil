import { DomainError } from '../../shared/domain/domain-error';
import { Money } from '../../shared/domain/money';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Derived from the amounts and the due date; never stored in the database. */
export const InvoiceStatus = {
  OPEN: 'OPEN',
  PARTIALLY_PAID: 'PARTIALLY_PAID',
  PAID: 'PAID',
  OVERDUE: 'OVERDUE',
} as const;
export type InvoiceStatus = (typeof InvoiceStatus)[keyof typeof InvoiceStatus];

/**
 * The invoice data the calculation needs (amounts in kuruş). A row loaded
 * with its allocations and returns (InvoiceWithDetails) fits this shape.
 */
export interface InvoiceData {
  id: string;
  number: string;
  workshopId: string;
  issueDate: Date;
  dueDate: Date;
  amount: number;
  allocations: { amount: number }[];
  returns: { status: string; lines: { amount: number }[] }[];
}

/**
 * Read model of an invoice with the rules for its open amount and status.
 * Nothing here is stored: it is calculated every time from the payment
 * allocations and received returns, so it can never go out of sync.
 */
export class Invoice {
  private constructor(private readonly data: InvoiceData) {}

  static from(data: InvoiceData): Invoice {
    return new Invoice(data);
  }

  /**
   * dueDate = issue (delivery) date + payment term. Calculated once, when the
   * invoice is issued; later term or policy changes do not move it.
   */
  static dueDateFor(issueDate: Date, paymentTermDays: number): Date {
    if (!Number.isSafeInteger(paymentTermDays) || paymentTermDays < 0) {
      throw new DomainError('INVALID_PAYMENT_TERM', 'The payment term must be 0 or more days.');
    }
    return new Date(issueDate.getTime() + paymentTermDays * MS_PER_DAY);
  }

  get id(): string {
    return this.data.id;
  }

  get dueDate(): Date {
    return this.data.dueDate;
  }

  get amount(): Money {
    return Money.fromKurus(this.data.amount);
  }

  /** Sum of the payment allocations to this invoice (FIFO, Phase 3). */
  get paidAmount(): Money {
    return Money.sum(this.data.allocations.map((a) => Money.fromKurus(a.amount)));
  }

  /** Credits of returns that were physically RECEIVED (Phase 4). */
  get returnedAmount(): Money {
    return Money.sum(
      this.data.returns
        .filter((r) => r.status === 'RECEIVED')
        .flatMap((r) => r.lines)
        .map((line) => Money.fromKurus(line.amount)),
    );
  }

  /**
   * open amount = amount − payment allocations − return credits.
   * Never below zero: if a return arrives after the invoice was paid, the
   * excess is workshop credit in the ledger, not a negative invoice.
   */
  get openAmount(): Money {
    const open = this.amount.subtract(this.paidAmount).subtract(this.returnedAmount);
    return open.isNegative() ? Money.ZERO : open;
  }

  isOverdue(now: Date): boolean {
    return this.openAmount.isPositive() && now.getTime() > this.data.dueDate.getTime();
  }

  /** Whole days past the due date while still open; 0 otherwise. */
  overdueDays(now: Date): number {
    if (!this.isOverdue(now)) return 0;
    return Math.floor((now.getTime() - this.data.dueDate.getTime()) / MS_PER_DAY);
  }

  status(now: Date): InvoiceStatus {
    if (this.openAmount.isZero()) return InvoiceStatus.PAID;
    if (this.isOverdue(now)) return InvoiceStatus.OVERDUE;
    if (this.openAmount.lessThan(this.amount)) return InvoiceStatus.PARTIALLY_PAID;
    return InvoiceStatus.OPEN;
  }
}
