import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { createTestApp, loginAs, USERS } from './helpers';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Delivery -> invoice -> ledger, the invoice screens and the account statement,
 * against the real test database. Each test creates and approves its own
 * orders, so it does not depend on what other test files changed.
 */
describe('Delivery, invoicing and ledger (integration)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const cookies: Record<'admin' | 'staff' | 'kaya' | 'demir', string[]> = {
    admin: [],
    staff: [],
    kaya: [],
    demir: [],
  };
  let kayaWorkshopId: string;
  let demirWorkshopId: string;
  let cheapestProductId: string;
  const api = () => request(app.getHttpServer());

  /** Places a one-line order for Kaya (clean account) and returns it. */
  async function placeOrder(quantity = 1) {
    const response = await api()
      .post('/api/orders')
      .set('Cookie', cookies.kaya)
      .send({ lines: [{ productId: cheapestProductId, quantity }] })
      .expect(201);
    return response.body;
  }

  async function approvedOrder(quantity = 1) {
    const order = await placeOrder(quantity);
    const response = await api()
      .post(`/api/orders/${order.id}/approve`)
      .set('Cookie', cookies.staff)
      .expect(200);
    expect(response.body.status).toBe('APPROVED');
    return response.body;
  }

  const deliver = (orderId: string, body: object = {}, cookie = cookies.staff) =>
    api().post(`/api/orders/${orderId}/deliver`).set('Cookie', cookie).send(body);

  const creditPreview = async () =>
    (await api().get('/api/orders/credit-preview').set('Cookie', cookies.kaya).expect(200)).body;

  beforeAll(async () => {
    app = await createTestApp();
    cookies.admin = await loginAs(app, USERS.admin);
    cookies.staff = await loginAs(app, USERS.staff);
    cookies.kaya = await loginAs(app, USERS.kaya);
    cookies.demir = await loginAs(app, USERS.demir);
    kayaWorkshopId = (await prisma.user.findUniqueOrThrow({ where: { email: USERS.kaya.email } }))
      .workshopId!;
    demirWorkshopId = (await prisma.user.findUniqueOrThrow({ where: { email: USERS.demir.email } }))
      .workshopId!;
    const cheapest = await prisma.product.findFirstOrThrow({
      where: { active: true },
      orderBy: { unitPrice: 'asc' },
    });
    cheapestProductId = cheapest.id;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  describe('recording a delivery', () => {
    it('issues an invoice with due date = delivery date + payment term and the order lines', async () => {
      const order = await approvedOrder(2);
      const response = await deliver(order.id, { note: 'Handed to the foreman' }).expect(200);
      expect(response.body.status).toBe('DELIVERED');

      const account = await prisma.creditAccount.findUniqueOrThrow({
        where: { workshopId: kayaWorkshopId },
      });
      const invoice = await prisma.invoice.findUniqueOrThrow({
        where: { orderId: order.id },
        include: { lines: true },
      });
      expect(invoice.amount).toBe(order.totalAmount);
      expect(invoice.number).toMatch(/^INV-\d{5}$/);
      expect(invoice.dueDate.getTime() - invoice.issueDate.getTime()).toBe(
        account.paymentTermDays * DAY_MS,
      );
      expect(invoice.lines).toEqual([
        expect.objectContaining({ productId: cheapestProductId, quantity: 2 }),
      ]);

      const delivery = await prisma.delivery.findUniqueOrThrow({ where: { orderId: order.id } });
      expect(delivery.note).toBe('Handed to the foreman');
      expect(delivery.deliveredAt).toEqual(invoice.issueDate);
    });

    it('appends a positive INVOICE ledger entry and leaves the exposure unchanged', async () => {
      const order = await approvedOrder();
      const before = await creditPreview();
      await deliver(order.id).expect(200);
      const after = await creditPreview();

      const invoice = await prisma.invoice.findUniqueOrThrow({ where: { orderId: order.id } });
      const entries = await prisma.ledgerEntry.findMany({ where: { referenceId: invoice.id } });
      expect(entries).toEqual([
        expect.objectContaining({
          type: 'INVOICE',
          referenceType: 'INVOICE',
          amount: order.totalAmount,
          workshopId: kayaWorkshopId,
        }),
      ]);
      // The amount moves from "approved, not delivered" into the ledger balance.
      expect(after.ledgerBalance).toBe(before.ledgerBalance + order.totalAmount);
      expect(after.approvedNotDelivered).toBe(before.approvedNotDelivered - order.totalAmount);
      expect(after.exposure).toBe(before.exposure);
    });

    it('records who delivered and issued it in the audit log and notifies the workshop', async () => {
      const order = await approvedOrder();
      await deliver(order.id).expect(200);
      const invoice = await prisma.invoice.findUniqueOrThrow({ where: { orderId: order.id } });
      const staff = await prisma.user.findUniqueOrThrow({ where: { email: USERS.staff.email } });

      const actions = await prisma.auditLog.findMany({
        where: { entityId: { in: [order.id, invoice.id] }, actorId: staff.id },
      });
      expect(actions.map((a) => a.action)).toEqual(
        expect.arrayContaining(['ORDER_DELIVERED', 'INVOICE_ISSUED']),
      );
      const notification = await prisma.notification.findFirst({
        where: { relatedInvoiceId: invoice.id, type: 'INVOICE_ISSUED' },
        include: { user: true },
      });
      expect(notification?.user.workshopId).toBe(kayaWorkshopId);
      expect(notification?.message).toContain(invoice.number);
    });

    it('gives consecutive invoice numbers', async () => {
      const first = await approvedOrder();
      const second = await approvedOrder();
      await deliver(first.id).expect(200);
      await deliver(second.id).expect(200);
      const [a, b] = await Promise.all(
        [first, second].map((o) => prisma.invoice.findUniqueOrThrow({ where: { orderId: o.id } })),
      );
      expect(Number(b.number.slice(4))).toBe(Number(a.number.slice(4)) + 1);
    });

    it('notifies the workshop when its order is approved (Observer)', async () => {
      const order = await approvedOrder();
      // OrderApproved is published without waiting for listeners; give them a moment.
      let found = null;
      for (let i = 0; i < 20 && !found; i++) {
        found = await prisma.notification.findFirst({
          where: { type: 'ORDER_APPROVED', message: { contains: order.id.slice(0, 8) } },
        });
        if (!found) await new Promise((resolve) => setTimeout(resolve, 50));
      }
      expect(found).not.toBeNull();
    });
  });

  describe('delivery errors', () => {
    it('returns 409 when delivering a rejected order and issues no invoice', async () => {
      const order = await placeOrder();
      await api()
        .post(`/api/orders/${order.id}/reject`)
        .set('Cookie', cookies.staff)
        .send({ reason: 'Out of stock' })
        .expect(200);
      const response = await deliver(order.id).expect(409);
      expect(response.body.error.code).toBe('ILLEGAL_ORDER_TRANSITION');
      expect(await prisma.invoice.count({ where: { orderId: order.id } })).toBe(0);
    });

    it('returns 409 when delivering a pending order', async () => {
      const order = await placeOrder();
      await deliver(order.id).expect(409);
    });

    it('returns 409 when the same order is delivered twice and keeps a single invoice', async () => {
      const order = await approvedOrder();
      await deliver(order.id).expect(200);
      await deliver(order.id).expect(409);
      expect(await prisma.invoice.count({ where: { orderId: order.id } })).toBe(1);
      const invoice = await prisma.invoice.findUniqueOrThrow({ where: { orderId: order.id } });
      expect(await prisma.ledgerEntry.count({ where: { referenceId: invoice.id } })).toBe(1);
    });

    it('returns 422 for a delivery date in the future or before the approval', async () => {
      const order = await approvedOrder();
      const tomorrow = new Date(Date.now() + DAY_MS).toISOString();
      const lastWeek = new Date(Date.now() - 7 * DAY_MS).toISOString();
      for (const deliveredAt of [tomorrow, lastWeek]) {
        const response = await deliver(order.id, { deliveredAt }).expect(422);
        expect(response.body.error.code).toBe('INVALID_DELIVERY_DATE');
      }
      const unchanged = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(unchanged.status).toBe('APPROVED');
    });

    it.each([
      ['a note longer than 500 characters', { note: 'x'.repeat(501) }],
      ['an invalid date', { deliveredAt: 'not-a-date' }],
      ['an unknown field', { amount: 1 }],
    ])('returns 400 for %s', async (_label, body) => {
      const order = await approvedOrder();
      const response = await deliver(order.id, body).expect(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('returns 403 when a workshop tries to record a delivery', async () => {
      const order = await approvedOrder();
      await deliver(order.id, {}, cookies.kaya).expect(403);
    });

    it('returns 401 for a delivery without a login', async () => {
      const order = await approvedOrder();
      await api().post(`/api/orders/${order.id}/deliver`).send({}).expect(401);
    });
  });

  describe('invoices', () => {
    it('shows a new invoice as OPEN with the full amount still open', async () => {
      const order = await approvedOrder();
      await deliver(order.id).expect(200);
      const invoice = await prisma.invoice.findUniqueOrThrow({ where: { orderId: order.id } });
      const response = await api()
        .get(`/api/invoices/${invoice.id}`)
        .set('Cookie', cookies.kaya)
        .expect(200);
      expect(response.body).toMatchObject({
        number: invoice.number,
        status: 'OPEN',
        amount: order.totalAmount,
        paidAmount: 0,
        openAmount: order.totalAmount,
      });
    });

    it('shows a partially paid invoice with its open amount (seed data)', async () => {
      const response = await api().get('/api/invoices').set('Cookie', cookies.demir).expect(200);
      const overdue = response.body.find((i: { status: string }) => i.status === 'OVERDUE');
      expect(overdue.paidAmount).toBeGreaterThan(0);
      expect(overdue.openAmount).toBe(overdue.amount - overdue.paidAmount - overdue.returnedAmount);
      expect(overdue.overdueDays).toBeGreaterThan(0);
    });

    it("lists only the workshop's own invoices, even when it asks for another workshop", async () => {
      const response = await api()
        .get(`/api/invoices?workshopId=${demirWorkshopId}`)
        .set('Cookie', cookies.kaya)
        .expect(200);
      expect(response.body.length).toBeGreaterThan(0);
      expect(
        response.body.every((i: { workshopId: string }) => i.workshopId === kayaWorkshopId),
      ).toBe(true);
    });

    it('filters invoices by derived status', async () => {
      const response = await api()
        .get('/api/invoices?status=OVERDUE')
        .set('Cookie', cookies.staff)
        .expect(200);
      expect(response.body.length).toBeGreaterThan(0);
      expect(response.body.every((i: { status: string }) => i.status === 'OVERDUE')).toBe(true);
    });

    it("returns 403 when a workshop opens another workshop's invoice", async () => {
      const demirInvoice = await prisma.invoice.findFirstOrThrow({
        where: { workshopId: demirWorkshopId },
      });
      await api().get(`/api/invoices/${demirInvoice.id}`).set('Cookie', cookies.kaya).expect(403);
      await api().get(`/api/invoices/${demirInvoice.id}`).set('Cookie', cookies.staff).expect(200);
    });

    it('returns 400 for an unknown status filter and 401 without a login', async () => {
      await api().get('/api/invoices?status=LOST').set('Cookie', cookies.kaya).expect(400);
      await api().get('/api/invoices').expect(401);
    });

    it('does not change the due date of existing invoices when the payment term changes', async () => {
      const before = await approvedOrder();
      await deliver(before.id).expect(200);
      const oldInvoice = await prisma.invoice.findUniqueOrThrow({ where: { orderId: before.id } });

      const account = await prisma.creditAccount.findUniqueOrThrow({
        where: { workshopId: kayaWorkshopId },
      });
      const newTerm = account.paymentTermDays + 15;
      // The admin changes the term through the API (with a reason), as in the UI.
      const changeTerm = (paymentTermDays: number, reason: string) =>
        api()
          .patch(`/api/credit/accounts/${kayaWorkshopId}/limit`)
          .set('Cookie', cookies.admin)
          .send({ newLimit: account.creditLimit, paymentTermDays, reason })
          .expect(200);
      await changeTerm(newTerm, 'Longer term agreed');
      try {
        const after = await approvedOrder();
        await deliver(after.id).expect(200);
        const newInvoice = await prisma.invoice.findUniqueOrThrow({ where: { orderId: after.id } });
        const reread = await prisma.invoice.findUniqueOrThrow({ where: { id: oldInvoice.id } });

        expect(reread.dueDate).toEqual(oldInvoice.dueDate);
        expect(newInvoice.dueDate.getTime() - newInvoice.issueDate.getTime()).toBe(
          newTerm * DAY_MS,
        );
      } finally {
        await changeTerm(account.paymentTermDays, 'Back to the standard term');
      }
    });
  });

  describe('account statement', () => {
    it('lists the ledger with a running balance that ends at the ledger balance', async () => {
      const order = await approvedOrder();
      await deliver(order.id).expect(200);
      const response = await api()
        .get('/api/ledger/statement')
        .set('Cookie', cookies.kaya)
        .expect(200);
      const { rows, closingBalance, totalDebit, totalCredit } = response.body;

      let running = 0;
      for (const row of rows) {
        running += row.debit - row.credit;
        expect(row.balance).toBe(running);
      }
      const sum = await prisma.ledgerEntry.aggregate({
        where: { workshopId: kayaWorkshopId },
        _sum: { amount: true },
      });
      expect(closingBalance).toBe(sum._sum.amount);
      expect(totalDebit - totalCredit).toBe(closingBalance);
      const invoice = await prisma.invoice.findUniqueOrThrow({ where: { orderId: order.id } });
      expect(
        rows.some((r: { description: string }) => r.description === `Invoice ${invoice.number}`),
      ).toBe(true);
    });

    it('shows payments and return credits as credits (seed data)', async () => {
      const response = await api()
        .get('/api/ledger/statement')
        .set('Cookie', cookies.kaya)
        .expect(200);
      const types = response.body.rows
        .filter((r: { credit: number }) => r.credit > 0)
        .map((r: { type: string }) => r.type);
      expect(types).toEqual(expect.arrayContaining(['PAYMENT', 'RETURN_CREDIT']));
    });

    it("returns 403 when a workshop asks for another workshop's statement", async () => {
      await api()
        .get(`/api/ledger/statement?workshopId=${demirWorkshopId}`)
        .set('Cookie', cookies.kaya)
        .expect(403);
    });

    it('lets staff read any statement but requires a workshop id', async () => {
      await api()
        .get(`/api/ledger/statement?workshopId=${demirWorkshopId}`)
        .set('Cookie', cookies.staff)
        .expect(200);
      const response = await api()
        .get('/api/ledger/statement')
        .set('Cookie', cookies.staff)
        .expect(400);
      expect(response.body.error.code).toBe('WORKSHOP_REQUIRED');
    });

    it('returns 401 for the statement without a login', async () => {
      await api().get('/api/ledger/statement').expect(401);
    });
  });
});
