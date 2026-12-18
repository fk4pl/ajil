import { NotificationType } from '@prisma/client';
import {
  InvoiceIssuedEvent,
  OrderApprovedEvent,
  OrderRejectedEvent,
  PaymentRecordedEvent,
  ReturnDecidedEvent,
  ReturnReceivedEvent,
} from '../../shared/events/domain-events';
import type {
  NotificationRepository,
  WorkshopNotification,
} from '../repositories/notification.repository';
import { DomainEventNotificationListener } from './domain-event-notification.listener';

describe('DomainEventNotificationListener (Observer)', () => {
  let sent: WorkshopNotification[];
  let listener: DomainEventNotificationListener;

  beforeEach(() => {
    sent = [];
    const repo = {
      createForWorkshopUsers: async (n: WorkshopNotification) => (sent.push(n), 1),
    };
    listener = new DomainEventNotificationListener(repo as unknown as NotificationRepository);
  });

  it('notifies the workshop when its order is approved', async () => {
    await listener.onOrderApproved(new OrderApprovedEvent('s1', 'w1', 'abcdef12-3456', 125_050));
    expect(sent).toEqual([
      {
        workshopId: 'w1',
        type: NotificationType.ORDER_APPROVED,
        message: 'Your order abcdef12 (1250.50 TRY) was approved.',
      },
    ]);
  });

  it('notifies the workshop with the reason when its order is rejected', async () => {
    await listener.onOrderRejected(
      new OrderRejectedEvent('s1', 'w1', 'abcdef12-3456', 'Over limit'),
    );
    expect(sent[0]).toMatchObject({
      type: NotificationType.ORDER_REJECTED,
      message: expect.stringContaining('Over limit'),
    });
  });

  it('notifies the workshop of a new invoice with its number, amount and due date', async () => {
    const event = new InvoiceIssuedEvent(
      's1',
      'w1',
      'inv-1',
      'INV-00042',
      50_000,
      new Date('2027-01-15T08:00:00Z'),
    );
    await listener.onInvoiceIssued(event);
    expect(sent[0]).toEqual({
      workshopId: 'w1',
      type: NotificationType.INVOICE_ISSUED,
      message: 'Invoice INV-00042 (500.00 TRY) was issued, due on 2027-01-15.',
      relatedInvoiceId: 'inv-1',
    });
  });

  it('notifies the workshop of a recorded payment', async () => {
    await listener.onPaymentRecorded(new PaymentRecordedEvent('s1', 'w1', 'pay-1', 250_000, 0));
    expect(sent).toEqual([
      {
        workshopId: 'w1',
        type: NotificationType.PAYMENT_RECORDED,
        message: 'Your payment of 2500.00 TRY was recorded.',
      },
    ]);
  });

  it('tells the workshop how much of an overpayment was kept as credit', async () => {
    await listener.onPaymentRecorded(
      new PaymentRecordedEvent('s1', 'w1', 'pay-1', 400_000, 60_000),
    );
    expect(sent[0].message).toBe(
      'Your payment of 4000.00 TRY was recorded. 600.00 TRY was kept as credit on your account.',
    );
  });

  it('notifies the workshop when its return is approved or rejected', async () => {
    await listener.onReturnDecided(
      new ReturnDecidedEvent('s1', 'w1', 'abcdef12-3456', 'INV-00007', true, null),
    );
    await listener.onReturnDecided(
      new ReturnDecidedEvent('s1', 'w1', 'abcdef12-3456', 'INV-00007', false, 'Parts were used'),
    );
    expect(sent.map((n) => n.type)).toEqual([
      NotificationType.RETURN_UPDATED,
      NotificationType.RETURN_UPDATED,
    ]);
    expect(sent[0].message).toBe(
      'Your return abcdef12 for invoice INV-00007 was approved. Please send the parts back.',
    );
    expect(sent[1].message).toContain('rejected: Parts were used');
  });

  it('notifies the workshop of a received return with the credit and any unused part', async () => {
    await listener.onReturnReceived(
      new ReturnReceivedEvent('s1', 'w1', 'abcdef12-3456', 'inv-1', 'INV-00007', 145_000, 45_000),
    );
    expect(sent[0]).toEqual({
      workshopId: 'w1',
      type: NotificationType.RETURN_UPDATED,
      message:
        'Your return abcdef12 for invoice INV-00007 was received and 1450.00 TRY was credited.' +
        ' 450.00 TRY was kept as credit on your account.',
      relatedInvoiceId: 'inv-1',
    });
  });

  it('does not throw when saving the notification fails (the action is already committed)', async () => {
    const failing = {
      createForWorkshopUsers: async () => {
        throw new Error('database down');
      },
    };
    const quiet = new DomainEventNotificationListener(failing as unknown as NotificationRepository);
    jest.spyOn(quiet['logger'], 'error').mockImplementation(() => undefined);
    await expect(
      quiet.onOrderApproved(new OrderApprovedEvent('s1', 'w1', 'o1', 100)),
    ).resolves.toBeUndefined();
  });
});
