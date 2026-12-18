// Pattern: Observer, see docs/DESIGN.md
//
// Subscribes to domain events and tells the workshop's users about them.
// The publishers (OrderService) do not know this class exists: adding or
// removing a reaction to an event never changes the code that publishes it.
import { Inject, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationType } from '@prisma/client';
import { Money } from '../../shared/domain/money';
import {
  DomainEvents,
  InvoiceIssuedEvent,
  OrderApprovedEvent,
  OrderRejectedEvent,
  PaymentRecordedEvent,
  ReturnDecidedEvent,
  ReturnReceivedEvent,
} from '../../shared/events/domain-events';
import {
  NOTIFICATION_REPOSITORY,
  type NotificationRepository,
  type WorkshopNotification,
} from '../repositories/notification.repository';

@Injectable()
export class DomainEventNotificationListener {
  private readonly logger = new Logger(DomainEventNotificationListener.name);

  constructor(
    @Inject(NOTIFICATION_REPOSITORY) private readonly notifications: NotificationRepository,
  ) {}

  @OnEvent(DomainEvents.ORDER_APPROVED)
  onOrderApproved(event: OrderApprovedEvent): Promise<void> {
    return this.notify({
      workshopId: event.workshopId,
      type: NotificationType.ORDER_APPROVED,
      message: `Your order ${shortId(event.orderId)} (${lira(event.totalAmount)}) was approved.`,
    });
  }

  @OnEvent(DomainEvents.ORDER_REJECTED)
  onOrderRejected(event: OrderRejectedEvent): Promise<void> {
    return this.notify({
      workshopId: event.workshopId,
      type: NotificationType.ORDER_REJECTED,
      message: `Your order ${shortId(event.orderId)} was rejected: ${event.reason}`,
    });
  }

  @OnEvent(DomainEvents.INVOICE_ISSUED)
  onInvoiceIssued(event: InvoiceIssuedEvent): Promise<void> {
    const due = event.dueDate.toISOString().slice(0, 10);
    return this.notify({
      workshopId: event.workshopId,
      type: NotificationType.INVOICE_ISSUED,
      message: `Invoice ${event.invoiceNumber} (${lira(event.amount)}) was issued, due on ${due}.`,
      relatedInvoiceId: event.invoiceId,
    });
  }

  @OnEvent(DomainEvents.PAYMENT_RECORDED)
  onPaymentRecorded(event: PaymentRecordedEvent): Promise<void> {
    const advance =
      event.unallocatedAmount > 0
        ? ` ${lira(event.unallocatedAmount)} was kept as credit on your account.`
        : '';
    return this.notify({
      workshopId: event.workshopId,
      type: NotificationType.PAYMENT_RECORDED,
      message: `Your payment of ${lira(event.amount)} was recorded.${advance}`,
    });
  }

  @OnEvent(DomainEvents.RETURN_DECIDED)
  onReturnDecided(event: ReturnDecidedEvent): Promise<void> {
    const outcome = event.approved
      ? 'was approved. Please send the parts back.'
      : `was rejected: ${event.rejectionReason ?? 'no reason given'}`;
    return this.notify({
      workshopId: event.workshopId,
      type: NotificationType.RETURN_UPDATED,
      message: `Your return ${shortId(event.returnId)} for invoice ${event.invoiceNumber} ${outcome}`,
    });
  }

  @OnEvent(DomainEvents.RETURN_RECEIVED)
  onReturnReceived(event: ReturnReceivedEvent): Promise<void> {
    const credit =
      event.unusedCredit > 0
        ? ` ${lira(event.unusedCredit)} was kept as credit on your account.`
        : '';
    return this.notify({
      workshopId: event.workshopId,
      type: NotificationType.RETURN_UPDATED,
      message:
        `Your return ${shortId(event.returnId)} for invoice ${event.invoiceNumber} was received ` +
        `and ${lira(event.creditAmount)} was credited.${credit}`,
      relatedInvoiceId: event.invoiceId,
    });
  }

  /**
   * The business action has already been committed when this runs, so a
   * failed notification must not turn it into an error: log it and go on.
   */
  private async notify(notification: WorkshopNotification): Promise<void> {
    try {
      await this.notifications.createForWorkshopUsers(notification);
    } catch (error) {
      this.logger.error(`Could not create a ${notification.type} notification`, error);
    }
  }
}

/** First 8 characters of a UUID, as shown on the order screens. */
function shortId(id: string): string {
  return id.slice(0, 8);
}

function lira(kurus: number): string {
  return `${Money.fromKurus(kurus).toString()} TRY`;
}
