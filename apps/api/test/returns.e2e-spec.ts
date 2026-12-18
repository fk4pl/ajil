import { INestApplication } from '@nestjs/common';
import { PrismaClient, Role } from '@prisma/client';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { createTestApp, loginAs, USERS } from './helpers';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Returns against the real test database. Like the payment tests, they use
 * their own workshop (created in beforeAll), so that invoices and credit left
 * by other test files cannot change where FIFO sends the return credit. The
 * tests inside each block run in order and build on each other.
 */
describe('Returns (integration)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const cookies: Record<'staff' | 'kaya' | 'garage', string[]> = {
    staff: [],
    kaya: [],
    garage: [],
  };
  let workshopId: string;
  /** The cheapest product; P is its unit price in kuruş. */
  let product: { id: string; unitPrice: number };
  let P: number;
  const api = () => request(app.getHttpServer());

  // ---------------------------------------------------------------- helpers

  /** Place an order for `quantity` x product as the test workshop; returns the order. */
  async function placeOrder(quantity: number) {
    return (
      await api()
        .post('/api/orders')
        .set('Cookie', cookies.garage)
        .send({ lines: [{ productId: product.id, quantity }] })
        .expect(201)
    ).body as { id: string };
  }

  async function approve(orderId: string) {
    return (
      await api().post(`/api/orders/${orderId}/approve`).set('Cookie', cookies.staff).expect(200)
    ).body;
  }

  async function deliver(orderId: string) {
    await api().post(`/api/orders/${orderId}/deliver`).set('Cookie', cookies.staff).expect(200);
    const invoices = (
      await api().get(`/api/invoices?workshopId=${workshopId}`).set('Cookie', cookies.staff)
    ).body as { orderId: string; id: string }[];
    return invoiceById(invoices.find((i) => i.orderId === orderId)!.id);
  }

  /** Place, approve and deliver an order for `quantity` units; returns its invoice. */
  async function newInvoice(quantity: number) {
    const order = await placeOrder(quantity);
    await approve(order.id);
    return deliver(order.id);
  }

  async function invoiceById(id: string) {
    return (await api().get(`/api/invoices/${id}`).set('Cookie', cookies.staff).expect(200)).body;
  }

  const requestReturn = (invoice: { id: string; lines: { id: string }[] }, quantity: number) =>
    api()
      .post('/api/returns')
      .set('Cookie', cookies.garage)
      .send({
        invoiceId: invoice.id,
        reason: 'Wrong part delivered',
        lines: [{ invoiceLineId: invoice.lines[0].id, quantity }],
      });

  const act = (id: string, action: 'approve' | 'reject' | 'receive', body?: object) =>
    api().post(`/api/returns/${id}/${action}`).set('Cookie', cookies.staff).send(body);

  /** Request, approve and receive a return of `quantity` units of the invoice's line. */
  async function receivedReturn(
    invoice: { id: string; lines: { id: string }[] },
    quantity: number,
  ) {
    const { id } = (await requestReturn(invoice, quantity).expect(201)).body;
    await act(id, 'approve').expect(200);
    return (await act(id, 'receive').expect(200)).body;
  }

  const statement = async () =>
    (
      await api()
        .get(`/api/ledger/statement?workshopId=${workshopId}`)
        .set('Cookie', cookies.staff)
        .expect(200)
    ).body as {
      closingBalance: number;
      rows: { type: string; referenceId: string; credit: number }[];
    };

  /** Pays whatever the test workshop owes, so a block starts with no open invoice. */
  async function settleAccount() {
    const owed = (await statement()).closingBalance;
    if (owed > 0) {
      await api()
        .post('/api/payments')
        .set('Cookie', cookies.staff)
        .send({ workshopId, amount: owed, method: 'BANK_TRANSFER', reference: 'E2E settle' })
        .expect(201);
    }
    expect((await statement()).closingBalance).toBe(0);
  }

  // ------------------------------------------------------------------ setup

  beforeAll(async () => {
    app = await createTestApp();
    const kaya = await prisma.user.findUniqueOrThrow({ where: { email: USERS.kaya.email } });
    const workshop = await prisma.workshop.create({
      data: {
        name: 'Returns Test Garage',
        taxNumber: `RET-${randomUUID().slice(0, 8)}`,
        phone: '0000',
        address: 'Test',
        creditAccount: { create: { creditLimit: 100_000_000, paymentTermDays: 30 } },
      },
    });
    workshopId = workshop.id;
    // Same password as the demo workshop users (the hash is copied, not re-computed).
    const user = await prisma.user.create({
      data: {
        email: `returns-${randomUUID().slice(0, 8)}@ajil.local`,
        passwordHash: kaya.passwordHash,
        name: 'Returns Tester',
        role: Role.WORKSHOP,
        workshopId,
      },
    });
    product = await prisma.product.findFirstOrThrow({
      where: { active: true },
      orderBy: { unitPrice: 'asc' },
    });
    P = product.unitPrice;

    cookies.staff = await loginAs(app, USERS.staff);
    cookies.kaya = await loginAs(app, USERS.kaya);
    cookies.garage = await loginAs(app, { email: user.email, password: USERS.kaya.password });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  // ------------------------------------------------------------------ tests

  describe('partial return on an open invoice and quantity checks', () => {
    let invoice: { id: string; amount: number; lines: { id: string }[] };

    it('lowers the open amount and the balance by the returned parts (partial return)', async () => {
      invoice = await newInvoice(4);
      const before = (await statement()).closingBalance;

      const ret = await receivedReturn(invoice, 1);

      expect(ret).toMatchObject({
        status: 'RECEIVED',
        totalAmount: P,
        appliedCredit: P,
        unusedCredit: 0,
      });
      expect(ret.allocations).toEqual([
        expect.objectContaining({ invoiceId: invoice.id, amount: P }),
      ]);
      const after = await invoiceById(invoice.id);
      expect(after).toMatchObject({
        returnedAmount: P,
        openAmount: invoice.amount - P,
        status: 'PARTIALLY_PAID',
      });
      const ledger = await statement();
      expect(ledger.closingBalance).toBe(before - P);
      expect(ledger.rows).toContainEqual(
        expect.objectContaining({ type: 'RETURN_CREDIT', referenceId: ret.id, credit: P }),
      );
    });

    it('shows the returnable quantity per invoice line', async () => {
      const response = await api()
        .get(`/api/returns/invoices/${invoice.id}/returnable`)
        .set('Cookie', cookies.garage)
        .expect(200);
      expect(response.body[0]).toMatchObject({ invoiced: 4, returned: 1, returnable: 3 });
    });

    it('rejects a return exceeding the invoiced quantity (422) and records nothing', async () => {
      const count = await prisma.return.count({ where: { invoiceId: invoice.id } });
      const response = await requestReturn(invoice, 4).expect(422);
      expect(response.body.error.code).toBe('RETURN_QUANTITY_EXCEEDED');
      expect(await prisma.return.count({ where: { invoiceId: invoice.id } })).toBe(count);
    });

    it('counts a pending request, so a second request cannot exceed the invoiced quantity', async () => {
      await requestReturn(invoice, 2).expect(201);
      const response = await requestReturn(invoice, 2).expect(422);
      expect(response.body.error.code).toBe('RETURN_QUANTITY_EXCEEDED');
    });

    it('lets only one of two simultaneous requests take the last unit (concurrency)', async () => {
      const results = await Promise.all([requestReturn(invoice, 1), requestReturn(invoice, 1)]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 422]);
    });

    it('frees the quantity of a rejected request', async () => {
      const pending = (
        await api().get('/api/returns?status=REQUESTED').set('Cookie', cookies.garage).expect(200)
      ).body as { id: string; lines: { quantity: number }[] }[];
      const one = pending.find((r) => r.lines[0].quantity === 1)!;
      const rejected = await act(one.id, 'reject', { reason: 'Parts were fitted' }).expect(200);
      expect(rejected.body).toMatchObject({
        status: 'REJECTED',
        rejectionReason: 'Parts were fitted',
      });
      await requestReturn(invoice, 1).expect(201);
    });
  });

  describe('illegal transitions', () => {
    let invoice: { id: string; lines: { id: string }[] };

    beforeAll(async () => {
      invoice = await newInvoice(2);
    });

    it('refuses to receive a return that was not approved (409) and writes no ledger entry', async () => {
      const { id } = (await requestReturn(invoice, 1).expect(201)).body;
      const response = await act(id, 'receive').expect(409);
      expect(response.body.error.code).toBe('ILLEGAL_RETURN_TRANSITION');
      expect((await statement()).rows.some((r) => r.referenceId === id)).toBe(false);
    });

    it('refuses to approve a rejected return (409)', async () => {
      const { id } = (await requestReturn(invoice, 1).expect(201)).body;
      await act(id, 'reject', { reason: 'Not ours' }).expect(200);
      const response = await act(id, 'approve').expect(409);
      expect(response.body.error.code).toBe('ILLEGAL_RETURN_TRANSITION');
    });
  });

  describe('return on a paid invoice: the credit pays later invoices (D-33)', () => {
    let paid: { id: string; amount: number; lines: { id: string }[] };
    let overdue: { id: string; amount: number };
    let ret: { id: string };

    beforeAll(async () => {
      await settleAccount();
    });

    it('rejects an order while an invoice is seriously overdue (baseline)', async () => {
      paid = await newInvoice(4);
      await settleAccount(); // `paid` is now PAID
      overdue = await newInvoice(1);
      // Test setup only: move the due date back so the invoice is overdue by
      // more than the policy allows (invoices are not append-only; the ledger is).
      await prisma.invoice.update({
        where: { id: overdue.id },
        data: { dueDate: new Date(Date.now() - 90 * DAY_MS) },
      });

      const decision = await approve((await placeOrder(1)).id);
      expect(decision.status).toBe('REJECTED');
      const rule = decision.creditCheckSnapshot.rules.find(
        (r: { rule: string }) => r.rule === 'OverdueInvoiceRule',
      );
      expect(rule.passed).toBe(false);
    });

    it('applies the credit to the overdue invoice in the same receipt and keeps the rest', async () => {
      expect((await invoiceById(paid.id)).status).toBe('PAID');

      ret = await receivedReturn(paid, 2); // 2P credit; the overdue invoice owes P

      expect(ret).toMatchObject({ appliedCredit: P, unusedCredit: P });
      const overdueNow = await invoiceById(overdue.id);
      expect(overdueNow).toMatchObject({ status: 'PAID', openAmount: 0, returnedAmount: P });
      // The paid invoice itself does not go below zero.
      expect(await invoiceById(paid.id)).toMatchObject({ status: 'PAID', openAmount: 0 });
      expect((await statement()).closingBalance).toBe(-P); // workshop credit
    });

    it('no longer holds the workshop: the next approval passes OverdueInvoiceRule', async () => {
      const order = await placeOrder(2);
      const decision = await approve(order.id);

      expect(decision.status).toBe('APPROVED');
      const rule = decision.creditCheckSnapshot.rules.find(
        (r: { rule: string }) => r.rule === 'OverdueInvoiceRule',
      );
      expect(rule.passed).toBe(true);
      expect(decision.creditCheckSnapshot.oldestOverdueDays).toBe(0);

      // Delivery: the unused credit is applied to the new invoice in the
      // delivery transaction; the ledger only gets the INVOICE entry.
      const before = (await statement()).closingBalance;
      const invoice = await deliver(order.id);

      expect(invoice).toMatchObject({
        amount: 2 * P,
        returnedAmount: P,
        openAmount: P,
        status: 'PARTIALLY_PAID',
      });
      expect((await statement()).closingBalance).toBe(before + 2 * P);
      const after = (
        await api().get(`/api/returns/${ret.id}`).set('Cookie', cookies.staff).expect(200)
      ).body;
      expect(after).toMatchObject({ appliedCredit: 2 * P, unusedCredit: 0 });
      expect(after.allocations.map((a: { invoiceId: string }) => a.invoiceId)).toEqual([
        overdue.id,
        invoice.id,
      ]);
    });
  });

  describe('validation and access control', () => {
    let invoice: { id: string; lines: { id: string }[] };
    let returnId: string;

    beforeAll(async () => {
      invoice = await newInvoice(2);
      returnId = (await requestReturn(invoice, 1).expect(201)).body.id;
    });

    it.each([
      ['a negative quantity', { quantity: -1 }],
      ['a zero quantity', { quantity: 0 }],
      ['a missing reason', { reason: undefined }],
      ['an unknown field', { extra: true }],
    ])('returns 400 for %s', async (_label, change) => {
      const { quantity = 1, ...rest } = change as { quantity?: number };
      const body = {
        invoiceId: invoice.id,
        reason: 'Wrong part',
        lines: [{ invoiceLineId: invoice.lines[0].id, quantity }],
        ...rest,
      };
      await api().post('/api/returns').set('Cookie', cookies.garage).send(body).expect(400);
    });

    it('returns 401 without a login', async () => {
      await api().get('/api/returns').expect(401);
      await api().post(`/api/returns/${returnId}/receive`).expect(401);
    });

    it("returns 403 when a workshop opens another workshop's return or invoice", async () => {
      await api().get(`/api/returns/${returnId}`).set('Cookie', cookies.kaya).expect(403);
      await api()
        .get(`/api/returns/invoices/${invoice.id}/returnable`)
        .set('Cookie', cookies.kaya)
        .expect(403);
      const list = (await api().get('/api/returns').set('Cookie', cookies.kaya).expect(200)).body;
      expect(list.some((r: { id: string }) => r.id === returnId)).toBe(false);
    });

    it("returns 403 when a workshop requests a return on another workshop's invoice", async () => {
      await api()
        .post('/api/returns')
        .set('Cookie', cookies.kaya)
        .send({
          invoiceId: invoice.id,
          reason: 'Not mine',
          lines: [{ invoiceLineId: invoice.lines[0].id, quantity: 1 }],
        })
        .expect(403);
    });

    it('returns 403 when a workshop user tries to approve or receive a return', async () => {
      await api()
        .post(`/api/returns/${returnId}/approve`)
        .set('Cookie', cookies.garage)
        .expect(403);
      await api()
        .post(`/api/returns/${returnId}/receive`)
        .set('Cookie', cookies.garage)
        .expect(403);
    });

    it('returns 403 when a supplier user tries to request a return', async () => {
      await api()
        .post('/api/returns')
        .set('Cookie', cookies.staff)
        .send({
          invoiceId: invoice.id,
          reason: 'Supplier',
          lines: [{ invoiceLineId: invoice.lines[0].id, quantity: 1 }],
        })
        .expect(403);
    });

    it('returns 404 for an unknown return', async () => {
      await act(randomUUID(), 'approve').expect(404);
    });
  });
});
