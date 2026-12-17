import { ForbiddenException } from '@nestjs/common';
import { LedgerEntryType, LedgerReferenceType, Role } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import { LedgerEntryFactory } from '../ledger/domain/ledger-entry-factory';
import type { LedgerEntryDraft } from '../ledger/domain/ledger-entry-draft';
import type { LedgerEntryRepository } from '../ledger/repositories/ledger-entry.repository';
import type { AuditLogRepository, AuditRecord } from '../shared/audit/audit-log.repository';
import { Money } from '../shared/domain/money';
import { InvoiceIssuedEvent } from '../shared/events/domain-events';
import type { TransactionClient } from '../shared/persistence/transaction-runner';
import { InvoicingService, type DeliveredOrder } from './invoicing.service';
import type { DeliveryRepository, NewDelivery } from './repositories/delivery.repository';
import type {
  InvoiceFilter,
  InvoiceForDisplay,
  InvoiceRepository,
  NewInvoice,
} from './repositories/invoice.repository';

/** Records what was saved, without a database. */
class FakeInvoices implements Pick<InvoiceRepository, 'findLatestNumber' | 'create'> {
  created: NewInvoice[] = [];
  constructor(public latest: string | null) {}
  async findLatestNumber() {
    return this.latest;
  }
  async create(invoice: NewInvoice) {
    this.created.push(invoice);
    this.latest = invoice.number;
    return { id: `inv-${this.created.length}` };
  }
}

const tx = {} as TransactionClient;
const deliveredAt = new Date('2026-12-10T08:00:00Z');

const order = (overrides: Partial<DeliveredOrder> = {}): DeliveredOrder => ({
  orderId: 'o1',
  workshopId: 'w1',
  lines: [
    {
      productId: 'p1',
      quantity: 2,
      unitPrice: Money.fromKurus(5_000),
      lineTotal: Money.fromKurus(10_000),
    },
    {
      productId: 'p2',
      quantity: 1,
      unitPrice: Money.fromKurus(2_500),
      lineTotal: Money.fromKurus(2_500),
    },
  ],
  deliveredAt,
  deliveredById: 'staff',
  note: 'Left at reception',
  paymentTermDays: 30,
  ...overrides,
});

describe('InvoicingService issuing an invoice on delivery', () => {
  let invoices: FakeInvoices;
  let deliveries: NewDelivery[];
  let entries: LedgerEntryDraft[];
  let audit: AuditRecord[];
  let service: InvoicingService;

  beforeEach(() => {
    invoices = new FakeInvoices('INV-00007');
    deliveries = [];
    entries = [];
    audit = [];
    const deliveryRepo: DeliveryRepository = {
      create: async (d) => (deliveries.push(d), { id: 'd1' }),
    };
    const ledgerRepo = { append: async (e: LedgerEntryDraft) => void entries.push(e) };
    const auditRepo: AuditLogRepository = { record: async (r) => void audit.push(r) };
    service = new InvoicingService(
      invoices as unknown as InvoiceRepository,
      deliveryRepo,
      ledgerRepo as unknown as LedgerEntryRepository,
      new LedgerEntryFactory(),
      auditRepo,
    );
  });

  it('records the delivery with who delivered it, when, and the note', async () => {
    await service.issueForDelivery(order(), tx);
    expect(deliveries).toEqual([
      { orderId: 'o1', deliveredAt, deliveredById: 'staff', note: 'Left at reception' },
    ]);
  });

  it('issues an invoice with the next number, the order lines and due date = delivery + term', async () => {
    await service.issueForDelivery(order(), tx);
    const invoice = invoices.created[0];
    expect(invoice).toMatchObject({
      number: 'INV-00008',
      orderId: 'o1',
      workshopId: 'w1',
      issueDate: deliveredAt,
      dueDate: new Date('2027-01-09T08:00:00Z'),
      createdById: 'staff',
    });
    expect(invoice.amount.toKurus()).toBe(12_500);
    expect(invoice.lines).toHaveLength(2);
  });

  it('appends a positive INVOICE ledger entry that references the invoice', async () => {
    await service.issueForDelivery(order(), tx);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      workshopId: 'w1',
      type: LedgerEntryType.INVOICE,
      referenceType: LedgerReferenceType.INVOICE,
      referenceId: 'inv-1',
      description: 'Invoice INV-00008',
      createdAt: deliveredAt,
    });
    expect(entries[0].amount.toKurus()).toBe(12_500);
  });

  it('writes an INVOICE_ISSUED audit record and returns the event to publish', async () => {
    const event = await service.issueForDelivery(order(), tx);
    expect(audit[0]).toMatchObject({
      actorId: 'staff',
      action: 'INVOICE_ISSUED',
      entityId: 'inv-1',
    });
    expect(event).toBeInstanceOf(InvoiceIssuedEvent);
    expect(event).toMatchObject({ invoiceId: 'inv-1', invoiceNumber: 'INV-00008', amount: 12_500 });
  });

  it('starts numbering at INV-00001 when there is no invoice yet', async () => {
    invoices.latest = null;
    await service.issueForDelivery(order(), tx);
    expect(invoices.created[0].number).toBe('INV-00001');
  });

  it('uses the payment term it is given, so a later term change does not affect this invoice', async () => {
    await service.issueForDelivery(order({ paymentTermDays: 15 }), tx);
    expect(invoices.created[0].dueDate).toEqual(new Date('2026-12-25T08:00:00Z'));
  });
});

describe('InvoicingService reading invoices', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  const workshopUser: AuthUser = {
    id: 'u1',
    email: 'w@x',
    name: 'W',
    role: Role.WORKSHOP,
    workshopId: 'w1',
  };
  const otherWorkshopUser: AuthUser = { ...workshopUser, id: 'u2', workshopId: 'w2' };
  const staff: AuthUser = {
    ...workshopUser,
    id: 's1',
    role: Role.SUPPLIER_STAFF,
    workshopId: null,
  };

  const record = (id: string, workshopId: string, dueDate: Date, paid: number[] = []) =>
    ({
      id,
      number: `INV-${id}`,
      orderId: `o-${id}`,
      workshopId,
      issueDate: new Date('2026-11-01T00:00:00Z'),
      dueDate,
      amount: 10_000,
      createdById: 's1',
      createdAt: new Date('2026-11-01T00:00:00Z'),
      workshop: { name: `Garage ${workshopId}` },
      lines: [],
      allocations: paid.map((amount, i) => ({
        id: `a${i}`,
        paymentId: 'p',
        invoiceId: id,
        amount,
        createdAt: now,
      })),
      returnCredits: [],
    }) as unknown as InvoiceForDisplay;

  const rows = [
    record('1', 'w1', new Date('2026-12-01T00:00:00Z')), // overdue
    record('2', 'w1', new Date('2027-01-01T00:00:00Z'), [4_000]), // partially paid
    record('3', 'w2', new Date('2027-01-01T00:00:00Z')),
  ];
  const repo = {
    findMany: async (filter: InvoiceFilter) =>
      rows.filter((r) => !filter.workshopId || r.workshopId === filter.workshopId),
    findById: async (id: string) => rows.find((r) => r.id === id) ?? null,
  };
  const service = new InvoicingService(
    repo as unknown as InvoiceRepository,
    {} as DeliveryRepository,
    {} as LedgerEntryRepository,
    new LedgerEntryFactory(),
    {} as AuditLogRepository,
  );

  it("gives a workshop only its own invoices, even if it asks for another workshop's", async () => {
    const list = await service.list(workshopUser, { workshopId: 'w2' }, now);
    expect(list.map((i) => i.id)).toEqual(['1', '2']);
  });

  it('lets the supplier see all invoices or filter by workshop', async () => {
    expect(await service.list(staff, {}, now)).toHaveLength(3);
    expect((await service.list(staff, { workshopId: 'w2' }, now)).map((i) => i.id)).toEqual(['3']);
  });

  it('returns the derived status and open amount and filters by status', async () => {
    const [overdue, partial] = await service.list(workshopUser, {}, now);
    expect(overdue).toMatchObject({ status: 'OVERDUE', openAmount: 10_000, overdueDays: 15 });
    expect(partial).toMatchObject({
      status: 'PARTIALLY_PAID',
      paidAmount: 4_000,
      openAmount: 6_000,
    });
    const onlyOverdue = await service.list(workshopUser, { status: 'OVERDUE' }, now);
    expect(onlyOverdue.map((i) => i.id)).toEqual(['1']);
  });

  it("returns 403 when a workshop opens another workshop's invoice and 404 for an unknown one", async () => {
    await expect(service.get(otherWorkshopUser, '1', now)).rejects.toThrow(ForbiddenException);
    await expect(service.get(staff, '1', now)).resolves.toMatchObject({ number: 'INV-1' });
    await expect(service.get(workshopUser, 'nope', now)).rejects.toMatchObject({ statusCode: 404 });
  });
});
