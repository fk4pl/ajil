import {
  DomainEvents,
  InvoiceIssuedEvent,
  OrderApprovedEvent,
  OrderRejectedEvent,
  PaymentRecordedEvent,
  ReturnReceivedEvent,
} from './domain-events';

describe('Domain events', () => {
  it('uses a unique name for every event', () => {
    const names = Object.values(DomainEvents);
    expect(new Set(names).size).toBe(names.length);
  });

  it('carries the actor, workshop and time of the event', () => {
    const event = new OrderApprovedEvent('user-1', 'workshop-1', 'order-1', 5000);
    expect(event.actorId).toBe('user-1');
    expect(event.workshopId).toBe('workshop-1');
    expect(event.occurredAt).toBeInstanceOf(Date);
  });

  it('creates every event type with its specific data', () => {
    expect(new OrderRejectedEvent('u', 'w', 'o', 'Credit limit exceeded').reason).toBe(
      'Credit limit exceeded',
    );
    expect(new InvoiceIssuedEvent('u', 'w', 'i', 'INV-1', 100, new Date()).invoiceNumber).toBe(
      'INV-1',
    );
    expect(new PaymentRecordedEvent('u', 'w', 'p', 100, 20).unallocatedAmount).toBe(20);
    expect(new ReturnReceivedEvent('u', 'w', 'r', 'i', 'INV-1', 300, 0).creditAmount).toBe(300);
  });
});
