import { ForbiddenException } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { OrderStatus, Role, WorkshopStatus, type Product } from '@prisma/client';
import type { ProductRepository } from '../catalog/repositories/product.repository';
import type { AuthUser } from '../common/auth/auth-user';
import type { CreditApprovalService, CreditCheckInput } from '../credit/credit-approval.service';
import type { DeliveredOrder, InvoicingService } from '../invoicing/invoicing.service';
import type { PaymentService } from '../payments/payment.service';
import type { ReturnCreditService } from '../returns/return-credit.service';
import { CreditCheckResult } from '../credit/domain/credit-check-result';
import type { RuleResult } from '../credit/domain/credit-rule';
import type { AuditLogRepository, AuditRecord } from '../shared/audit/audit-log.repository';
import { Money } from '../shared/domain/money';
import { DomainEvents, InvoiceIssuedEvent } from '../shared/events/domain-events';
import type {
  TransactionClient,
  TransactionRunner,
} from '../shared/persistence/transaction-runner';
import type { Order } from './domain/order';
import { IllegalOrderTransitionError } from './domain/order-state';
import { OrderService } from './order.service';
import type { OrderDetails, OrderFilter, OrderRepository } from './repositories/order.repository';

/** Keeps orders in a Map, in the same shape the Prisma repository returns. */
class FakeOrderRepository implements OrderRepository {
  rows = new Map<string, OrderDetails>();
  async findById(id: string) {
    return this.rows.get(id) ?? null;
  }
  async findMany(filter: OrderFilter) {
    return [...this.rows.values()].filter(
      (o) =>
        (!filter.workshopId || o.workshopId === filter.workshopId) &&
        (!filter.status || o.status === filter.status),
    );
  }
  async sumApprovedNotDelivered(workshopId: string) {
    return [...this.rows.values()]
      .filter((o) => o.workshopId === workshopId && o.status === OrderStatus.APPROVED)
      .reduce((sum, o) => sum + o.totalAmount, 0);
  }
  async create(order: Order) {
    this.rows.set(order.id, {
      id: order.id,
      workshopId: order.workshopId,
      status: order.status,
      totalAmount: order.totalAmount.toKurus(),
      createdById: order.createdById,
      createdAt: order.createdAt,
      decidedById: null,
      decidedAt: null,
      rejectionReason: null,
      cancelledAt: null,
      creditCheckSnapshot: null,
      policyVersion: null,
      workshop: { name: 'Garage' },
      lines: order.lines.map((l, i) => ({
        id: `l${i}`,
        orderId: order.id,
        productId: l.productId,
        quantity: l.quantity,
        unitPrice: l.unitPrice.toKurus(),
        lineTotal: l.lineTotal.toKurus(),
        product: { sku: 'SKU', name: 'Part' },
      })),
    });
  }
  async save(order: Order, previousStatus: OrderStatus) {
    const row = this.rows.get(order.id)!;
    if (row.status !== previousStatus) throw new Error('CONCURRENT_UPDATE');
    Object.assign(row, {
      status: order.status,
      decidedById: order.decision?.decidedById ?? null,
      decidedAt: order.decision?.decidedAt ?? null,
      creditCheckSnapshot: order.decision?.snapshot ?? null,
      policyVersion: order.decision?.policyVersion ?? null,
      rejectionReason: order.rejectionReason,
      cancelledAt: order.cancelledAt,
    });
  }
}

class FakeProducts implements Pick<ProductRepository, 'findByIds'> {
  constructor(private readonly products: Product[]) {}
  async findByIds(ids: string[]) {
    return this.products.filter((p) => ids.includes(p.id));
  }
}

/** Runs the work immediately, without a database. */
const fakeTransactions: TransactionRunner = {
  run: (work) => work({} as TransactionClient),
};

const product = (id: string, unitPrice: number, active = true): Product => ({
  id,
  sku: id,
  name: `Part ${id}`,
  brand: 'Bosch',
  compatibility: 'Any',
  unitPrice,
  active,
  createdById: null,
  createdAt: new Date(),
  updatedAt: new Date(),
});

const workshop: AuthUser = {
  id: 'u1',
  email: 'w@x',
  name: 'W',
  role: Role.WORKSHOP,
  workshopId: 'w1',
};
const otherWorkshop: AuthUser = { ...workshop, id: 'u2', workshopId: 'w2' };
const staff: AuthUser = {
  id: 's1',
  email: 's@x',
  name: 'S',
  role: Role.SUPPLIER_STAFF,
  workshopId: null,
};

/** A credit service stub whose rules pass or fail as the test decides. */
function creditStub(rules: RuleResult[]) {
  const calls: CreditCheckInput[] = [];
  const locked: string[] = [];
  const stub = {
    lockAccount: async (workshopId: string) => {
      locked.push(workshopId);
      return { workshopId, paymentTermDays: 30 };
    },
    check: async (input: CreditCheckInput) => {
      calls.push(input);
      const context = {
        workshopStatus: WorkshopStatus.ACTIVE,
        creditLimit: Money.fromKurus(100_000),
        exposure: input.approvedNotDelivered,
        orderTotal: input.orderTotal,
        oldestOverdueDays: 0,
        maxOverdueDaysBeforeHold: 15,
      };
      return new CreditCheckResult(context, rules, 1);
    },
  };
  return { stub: stub as unknown as CreditApprovalService, calls, locked };
}

const PASS: RuleResult[] = [{ rule: 'CreditLimitRule', passed: true, message: 'fits' }];
const FAIL: RuleResult[] = [
  { rule: 'CreditLimitRule', passed: false, message: 'Order total exceeds the available credit.' },
];

describe('OrderService', () => {
  let orders: FakeOrderRepository;
  let audit: AuditRecord[];
  let emitted: { name: string; event: unknown }[];
  let delivered: DeliveredOrder[];
  /** Transactions seen by invoicing and by the advance step, in call order. */
  let deliveryTx: { step: string; tx: TransactionClient; workshopId?: string }[];

  function service(rules: RuleResult[] = PASS) {
    const credit = creditStub(rules);
    const auditRepo: AuditLogRepository = { record: async (entry) => void audit.push(entry) };
    const events = {
      emit: (name: string, event: unknown) => emitted.push({ name, event }),
      emitAsync: async (name: string, event: unknown) => [emitted.push({ name, event })],
    };
    /** Stands in for invoicing: remembers what it was asked to invoice. */
    const invoicing = {
      issueForDelivery: async (order: DeliveredOrder, tx: TransactionClient) => {
        delivered.push(order);
        deliveryTx.push({ step: 'invoice', tx });
        const amount = order.lines.reduce((sum, l) => sum + l.lineTotal.toKurus(), 0);
        return new InvoiceIssuedEvent(
          order.deliveredById,
          order.workshopId,
          'inv-1',
          'INV-00001',
          amount,
          new Date(),
        );
      },
    };
    /** Stands in for payments: remembers that the advance step ran, and where. */
    const payments = {
      applyAdvances: async (workshopId: string, _actorId: string, tx: TransactionClient) => {
        deliveryTx.push({ step: 'advance', tx, workshopId });
      },
    };
    /** Stands in for returns: remembers that the return credit step ran, and where. */
    const returnCredits = {
      applyToOpenInvoices: async (workshopId: string, _actorId: string, tx: TransactionClient) => {
        deliveryTx.push({ step: 'returnCredit', tx, workshopId });
      },
    };
    const svc = new OrderService(
      orders,
      new FakeProducts([
        product('p1', 10_000),
        product('p2', 2_500),
        product('old', 100, false),
      ]) as unknown as ProductRepository,
      credit.stub,
      fakeTransactions,
      auditRepo,
      events as unknown as EventEmitter2,
      invoicing as unknown as InvoicingService,
      payments as unknown as PaymentService,
      returnCredits as unknown as ReturnCreditService,
    );
    return { svc, credit };
  }

  const place = (svc: OrderService, user = workshop) =>
    svc.place(user, {
      lines: [
        { productId: 'p1', quantity: 2 },
        { productId: 'p2', quantity: 1 },
      ],
    });

  beforeEach(() => {
    orders = new FakeOrderRepository();
    audit = [];
    emitted = [];
    delivered = [];
    deliveryTx = [];
  });

  describe('placing an order', () => {
    it("creates a pending order for the user's workshop with current prices", async () => {
      const view = await place(service().svc);
      expect(view).toMatchObject({
        workshopId: 'w1',
        status: 'PENDING_APPROVAL',
        totalAmount: 22_500,
      });
      expect(audit[0]).toMatchObject({ actorId: 'u1', action: 'ORDER_PLACED' });
    });

    it('returns 404 for an unknown product', async () => {
      await expect(
        service().svc.place(workshop, { lines: [{ productId: 'missing', quantity: 1 }] }),
      ).rejects.toMatchObject({ code: 'PRODUCT_NOT_FOUND', statusCode: 404 });
    });

    it('refuses an inactive product', async () => {
      await expect(
        service().svc.place(workshop, { lines: [{ productId: 'old', quantity: 1 }] }),
      ).rejects.toMatchObject({ code: 'PRODUCT_INACTIVE' });
    });

    it('does not let a supplier user place an order', async () => {
      await expect(place(service().svc, staff)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('approval', () => {
    it('approves when the credit check passes, stores the snapshot and publishes OrderApproved', async () => {
      const { svc, credit } = service(PASS);
      const placed = await place(svc);
      const view = await svc.approve(staff, placed.id);

      expect(view.status).toBe('APPROVED');
      expect(view.creditCheckSnapshot?.rules).toEqual(PASS);
      expect(view.policyVersion).toBe(1);
      expect(credit.locked).toEqual(['w1']);
      expect(audit.at(-1)).toMatchObject({ actorId: 's1', action: 'ORDER_APPROVED' });
      expect(emitted).toEqual([
        {
          name: DomainEvents.ORDER_APPROVED,
          event: expect.objectContaining({ orderId: placed.id }),
        },
      ]);
    });

    it('rejects automatically with the failed rule as the reason', async () => {
      const { svc } = service(FAIL);
      const placed = await place(svc);
      const view = await svc.approve(staff, placed.id);

      expect(view.status).toBe('REJECTED');
      expect(view.rejectionReason).toBe('Order total exceeds the available credit.');
      expect(audit.at(-1)).toMatchObject({
        action: 'ORDER_REJECTED',
        data: expect.objectContaining({ rejectedBy: 'CREDIT_CHECK' }),
      });
      expect(emitted[0].name).toBe(DomainEvents.ORDER_REJECTED);
    });

    it('counts other approved orders of the workshop in the exposure', async () => {
      const { svc, credit } = service(PASS);
      const first = await place(svc);
      await svc.approve(staff, first.id);
      const second = await place(svc);
      await svc.approve(staff, second.id);
      expect(credit.calls[1].approvedNotDelivered.toKurus()).toBe(22_500);
    });

    it('refuses to approve an order that is already rejected (409)', async () => {
      const { svc } = service(FAIL);
      const placed = await place(svc);
      await svc.approve(staff, placed.id);
      await expect(svc.approve(staff, placed.id)).rejects.toThrow(IllegalOrderTransitionError);
    });

    it('returns 404 for an unknown order', async () => {
      await expect(service().svc.approve(staff, 'nope')).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe('manual rejection', () => {
    it("rejects with the supplier's reason even if the credit check would pass", async () => {
      const { svc } = service(PASS);
      const placed = await place(svc);
      const view = await svc.reject(staff, placed.id, 'Part is out of stock');
      expect(view.status).toBe('REJECTED');
      expect(view.rejectionReason).toBe('Part is out of stock');
      expect(view.creditCheckSnapshot).not.toBeNull();
      expect(audit.at(-1)?.data).toMatchObject({ rejectedBy: 'SUPPLIER' });
    });
  });

  describe('cancellation', () => {
    it('lets the workshop cancel its pending order', async () => {
      const { svc } = service();
      const placed = await place(svc);
      const view = await svc.cancel(workshop, placed.id);
      expect(view.status).toBe('CANCELLED');
      expect(view.cancelledAt).toBeInstanceOf(Date);
    });

    it('refuses to cancel an approved order', async () => {
      const { svc } = service(PASS);
      const placed = await place(svc);
      await svc.approve(staff, placed.id);
      await expect(svc.cancel(workshop, placed.id)).rejects.toMatchObject({
        code: 'ILLEGAL_ORDER_TRANSITION',
      });
    });

    it("refuses to cancel another workshop's order (403)", async () => {
      const { svc } = service();
      const placed = await place(svc);
      await expect(svc.cancel(otherWorkshop, placed.id)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('reading orders', () => {
    it('gives a workshop only its own orders, even if it asks for another workshop', async () => {
      const { svc } = service();
      await place(svc);
      await place(svc, otherWorkshop);
      const list = await svc.list(workshop, { workshopId: 'w2' });
      expect(list.map((o) => o.workshopId)).toEqual(['w1']);
    });

    it('lets the supplier filter by status', async () => {
      const { svc } = service(PASS);
      const a = await place(svc);
      await place(svc);
      await svc.approve(staff, a.id);
      const pending = await svc.list(staff, { status: OrderStatus.PENDING_APPROVAL });
      expect(pending).toHaveLength(1);
    });

    it("returns 403 when a workshop opens another workshop's order", async () => {
      const { svc } = service();
      const placed = await place(svc);
      await expect(svc.get(otherWorkshop, placed.id)).rejects.toThrow(ForbiddenException);
      await expect(svc.get(staff, placed.id)).resolves.toMatchObject({ id: placed.id });
    });
  });

  describe('delivery', () => {
    async function approvedOrder(svc: OrderService) {
      const placed = await place(svc);
      await svc.approve(staff, placed.id);
      emitted = [];
      return placed;
    }

    it('marks an approved order DELIVERED and asks invoicing for the invoice', async () => {
      const { svc, credit } = service(PASS);
      const placed = await approvedOrder(svc);
      const view = await svc.deliver(staff, placed.id, { note: 'Front desk' });

      expect(view.status).toBe('DELIVERED');
      expect(credit.locked.at(-1)).toBe('w1');
      expect(delivered).toHaveLength(1);
      expect(delivered[0]).toMatchObject({
        orderId: placed.id,
        workshopId: 'w1',
        deliveredById: 's1',
        note: 'Front desk',
        paymentTermDays: 30,
      });
      expect(delivered[0].lines).toHaveLength(2);
    });

    it("applies the workshop's advance and unused return credit right after issuing the invoice, in the same transaction", async () => {
      const { svc } = service(PASS);
      const placed = await approvedOrder(svc);
      await svc.deliver(staff, placed.id, {});

      expect(deliveryTx.map((call) => call.step)).toEqual(['invoice', 'advance', 'returnCredit']);
      expect(deliveryTx[1].workshopId).toBe('w1');
      expect(deliveryTx[2].workshopId).toBe('w1');
      expect(deliveryTx[1].tx).toBe(deliveryTx[0].tx);
      expect(deliveryTx[2].tx).toBe(deliveryTx[0].tx);
    });

    it('does not apply an advance when the delivery is refused', async () => {
      const { svc } = service(FAIL);
      const placed = await place(svc);
      await svc.approve(staff, placed.id); // rejected by the credit check
      await expect(svc.deliver(staff, placed.id, {})).rejects.toThrow(IllegalOrderTransitionError);
      expect(deliveryTx).toHaveLength(0);
    });

    it('publishes InvoiceIssued after the transaction and audits the delivery', async () => {
      const { svc } = service(PASS);
      const placed = await approvedOrder(svc);
      await svc.deliver(staff, placed.id, {});
      expect(emitted).toEqual([
        {
          name: DomainEvents.INVOICE_ISSUED,
          event: expect.objectContaining({ invoiceId: 'inv-1', amount: 22_500 }),
        },
      ]);
      expect(audit.at(-1)).toMatchObject({ action: 'ORDER_DELIVERED', entityId: placed.id });
    });

    it('no longer counts a delivered order as approved but not delivered', async () => {
      const { svc } = service(PASS);
      const placed = await approvedOrder(svc);
      expect(await orders.sumApprovedNotDelivered('w1')).toBe(22_500);
      await svc.deliver(staff, placed.id, {});
      expect(await orders.sumApprovedNotDelivered('w1')).toBe(0);
    });

    it('refuses to deliver a rejected order (409) and issues no invoice', async () => {
      const { svc } = service(FAIL);
      const placed = await place(svc);
      await svc.approve(staff, placed.id); // rejected by the credit check
      await expect(svc.deliver(staff, placed.id, {})).rejects.toThrow(IllegalOrderTransitionError);
      expect(delivered).toHaveLength(0);
      expect(emitted.filter((e) => e.name === DomainEvents.INVOICE_ISSUED)).toHaveLength(0);
    });

    it('refuses to deliver a pending order or the same order twice', async () => {
      const { svc } = service(PASS);
      const pending = await place(svc);
      await expect(svc.deliver(staff, pending.id, {})).rejects.toMatchObject({ statusCode: 409 });

      const placed = await approvedOrder(svc);
      await svc.deliver(staff, placed.id, {});
      await expect(svc.deliver(staff, placed.id, {})).rejects.toMatchObject({
        code: 'ILLEGAL_ORDER_TRANSITION',
      });
      expect(delivered).toHaveLength(1);
    });

    it('refuses a delivery date in the future', async () => {
      const { svc } = service(PASS);
      const placed = await approvedOrder(svc);
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await expect(svc.deliver(staff, placed.id, { deliveredAt: tomorrow })).rejects.toMatchObject({
        code: 'INVALID_DELIVERY_DATE',
      });
      expect(delivered).toHaveLength(0);
    });
  });
});
