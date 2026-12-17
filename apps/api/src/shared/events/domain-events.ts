// Pattern: Observer, see docs/DESIGN.md
//
// Domain events are published with EventEmitter2 (@nestjs/event-emitter):
//   this.events.emit(DomainEvents.ORDER_APPROVED, new OrderApprovedEvent(...));
// Listeners subscribe with:
//   @OnEvent(DomainEvents.ORDER_APPROVED) handle(event: OrderApprovedEvent) { ... }
// The publisher does not know who listens (notifications, audit log, ...).

/** Event names, kept in one place so publishers and listeners cannot drift apart. */
export const DomainEvents = {
  ORDER_APPROVED: 'order.approved',
  ORDER_REJECTED: 'order.rejected',
  INVOICE_ISSUED: 'invoice.issued',
  PAYMENT_RECORDED: 'payment.recorded',
  RETURN_DECIDED: 'return.decided',
  RETURN_RECEIVED: 'return.received',
} as const;

export type DomainEventName = (typeof DomainEvents)[keyof typeof DomainEvents];

/** Common fields of every domain event. Amounts are integer kuruş. */
export abstract class DomainEvent {
  readonly occurredAt: Date = new Date();

  protected constructor(
    /** User who caused the event (for the audit log). */
    readonly actorId: string,
    readonly workshopId: string,
  ) {}
}

export class OrderApprovedEvent extends DomainEvent {
  constructor(
    actorId: string,
    workshopId: string,
    readonly orderId: string,
    readonly totalAmount: number,
  ) {
    super(actorId, workshopId);
  }
}

export class OrderRejectedEvent extends DomainEvent {
  constructor(
    actorId: string,
    workshopId: string,
    readonly orderId: string,
    readonly reason: string,
  ) {
    super(actorId, workshopId);
  }
}

export class InvoiceIssuedEvent extends DomainEvent {
  constructor(
    actorId: string,
    workshopId: string,
    readonly invoiceId: string,
    readonly invoiceNumber: string,
    readonly amount: number,
    readonly dueDate: Date,
  ) {
    super(actorId, workshopId);
  }
}

export class PaymentRecordedEvent extends DomainEvent {
  constructor(
    actorId: string,
    workshopId: string,
    readonly paymentId: string,
    readonly amount: number,
    /** Part of the payment that did not cover any invoice (workshop credit). */
    readonly unallocatedAmount: number,
  ) {
    super(actorId, workshopId);
  }
}

export class ReturnReceivedEvent extends DomainEvent {
  constructor(
    actorId: string,
    workshopId: string,
    readonly returnId: string,
    readonly invoiceId: string,
    readonly invoiceNumber: string,
    readonly creditAmount: number,
    /** Part of the credit that did not cover any invoice (kept as workshop credit). */
    readonly unusedCredit: number,
  ) {
    super(actorId, workshopId);
  }
}

/** A return request was approved or rejected by the supplier. */
export class ReturnDecidedEvent extends DomainEvent {
  constructor(
    actorId: string,
    workshopId: string,
    readonly returnId: string,
    readonly invoiceNumber: string,
    readonly approved: boolean,
    readonly rejectionReason: string | null,
  ) {
    super(actorId, workshopId);
  }
}
