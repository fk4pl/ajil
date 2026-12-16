import { INestApplication } from '@nestjs/common';
import { PrismaClient, Role } from '@prisma/client';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { createTestApp, loginAs, USERS } from './helpers';

/**
 * Payments against the real test database. The tests use their own workshop,
 * created in beforeAll, so that invoices and advances left by other test files
 * (and the seed) cannot change which invoice FIFO picks. The tests in the
 * first block run in order and build on each other, like a real account.
 */
describe('Payments (integration)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const cookies: Record<'staff' | 'kaya' | 'garage', string[]> = {
    staff: [],
    kaya: [],
    garage: [],
  };
  let workshopId: string;
  let garageUserId: string;
  let product: { id: string; unitPrice: number };
  const api = () => request(app.getHttpServer());

  /** Place, approve and deliver an order worth at least `minKurus`; returns its invoice. */
  async function newInvoice(minKurus = 5_000) {
    const quantity = Math.ceil(minKurus / product.unitPrice);
    const order = (
      await api()
        .post('/api/orders')
        .set('Cookie', cookies.garage)
        .send({ lines: [{ productId: product.id, quantity }] })
        .expect(201)
    ).body;
    await api().post(`/api/orders/${order.id}/approve`).set('Cookie', cookies.staff).expect(200);
    await api().post(`/api/orders/${order.id}/deliver`).set('Cookie', cookies.staff).expect(200);
    return invoiceOfOrder(order.id);
  }

  async function invoiceOfOrder(orderId: string) {
    const invoices = (
      await api().get(`/api/invoices?workshopId=${workshopId}`).set('Cookie', cookies.staff)
    ).body as { orderId: string; id: string }[];
    return invoiceById(invoices.find((i) => i.orderId === orderId)!.id);
  }

  async function invoiceById(id: string) {
    return (await api().get(`/api/invoices/${id}`).set('Cookie', cookies.staff).expect(200)).body;
  }

  const pay = (amount: number, extra: object = {}, cookie = cookies.staff) =>
    api()
      .post('/api/payments')
      .set('Cookie', cookie)
      .send({ workshopId, amount, method: 'BANK_TRANSFER', reference: 'E2E', ...extra });

  /** Pays every open invoice of the test workshop, so the next test starts from a zero balance. */
  async function settleAccount() {
    const owed = await balance();
    if (owed > 0) await pay(owed).expect(201);
    expect(await balance()).toBe(0);
  }

  const balance = async () =>
    (
      await api()
        .get(`/api/ledger/statement?workshopId=${workshopId}`)
        .set('Cookie', cookies.staff)
        .expect(200)
    ).body.closingBalance as number;

  beforeAll(async () => {
    app = await createTestApp();
    const kaya = await prisma.user.findUniqueOrThrow({ where: { email: USERS.kaya.email } });
    const workshop = await prisma.workshop.create({
      data: {
        name: 'Payments Test Garage',
        taxNumber: `PAY-${randomUUID().slice(0, 8)}`,
        phone: '0000',
        address: 'Test',
        creditAccount: { create: { creditLimit: 100_000_000, paymentTermDays: 30 } },
      },
    });
    workshopId = workshop.id;
    // Same password as the demo workshop users (the hash is copied, not re-computed).
    const user = await prisma.user.create({
      data: {
        email: `payments-${randomUUID().slice(0, 8)}@ajil.local`,
        passwordHash: kaya.passwordHash,
        name: 'Payments Tester',
        role: Role.WORKSHOP,
        workshopId,
      },
    });
    garageUserId = user.id;
    product = await prisma.product.findFirstOrThrow({
      where: { active: true },
      orderBy: { unitPrice: 'asc' },
    });

    cookies.staff = await loginAs(app, USERS.staff);
    cookies.kaya = await loginAs(app, USERS.kaya);
    cookies.garage = await loginAs(app, { email: user.email, password: USERS.kaya.password });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('recording payments, FIFO allocation and advances', () => {
    let first: { id: string; amount: number };
    let second: { id: string; amount: number };
    let advanceKurus: number;

    it('marks an invoice PARTIALLY_PAID after a partial payment and lowers the balance', async () => {
      first = await newInvoice();
      const response = await pay(1_000).expect(201);

      expect(response.body).toMatchObject({
        workshopId,
        amount: 1_000,
        allocatedAmount: 1_000,
        unallocatedAmount: 0,
        allocations: [{ invoiceId: first.id, amount: 1_000 }],
      });
      expect(await invoiceById(first.id)).toMatchObject({
        status: 'PARTIALLY_PAID',
        paidAmount: 1_000,
        openAmount: first.amount - 1_000,
      });
      expect(await balance()).toBe(first.amount - 1_000);
    });

    it('appends a negative PAYMENT ledger entry, an audit record and a workshop notification', async () => {
      const payment = (await pay(500).expect(201)).body;

      const entry = await prisma.ledgerEntry.findFirstOrThrow({
        where: { referenceType: 'PAYMENT', referenceId: payment.id },
      });
      expect(entry).toMatchObject({ type: 'PAYMENT', amount: -500, workshopId });
      const audit = await prisma.auditLog.findFirst({
        where: { action: 'PAYMENT_RECORDED', entityId: payment.id },
      });
      expect(audit).not.toBeNull();
      const notifications = await prisma.notification.findMany({
        where: { userId: garageUserId, type: 'PAYMENT_RECORDED' },
      });
      // One per payment so far: 10.00 TRY (previous test) and 5.00 TRY (this one).
      expect(notifications.map((n) => n.message).sort()).toEqual([
        'Your payment of 10.00 TRY was recorded.',
        'Your payment of 5.00 TRY was recorded.',
      ]);
    });

    it('pays the invoice with the oldest due date first and continues with the next (FIFO)', async () => {
      second = await newInvoice();
      const openFirst = (await invoiceById(first.id)).openAmount;

      const response = await pay(openFirst + 700).expect(201);

      expect(response.body.allocations).toEqual([
        expect.objectContaining({ invoiceId: first.id, amount: openFirst }),
        expect.objectContaining({ invoiceId: second.id, amount: 700 }),
      ]);
      expect((await invoiceById(first.id)).status).toBe('PAID');
      expect(await invoiceById(second.id)).toMatchObject({
        status: 'PARTIALLY_PAID',
        paidAmount: 700,
      });
    });

    it('keeps an overpayment as workshop credit (advance): the balance becomes negative', async () => {
      const openSecond = (await invoiceById(second.id)).openAmount;
      advanceKurus = 2_000;

      const response = await pay(openSecond + advanceKurus).expect(201);

      expect(response.body.unallocatedAmount).toBe(advanceKurus);
      expect((await invoiceById(second.id)).status).toBe('PAID');
      expect(await balance()).toBe(-advanceKurus);
    });

    it('applies the advance to the next invoice when it is delivered, without a new ledger entry', async () => {
      const entriesBefore = await prisma.ledgerEntry.count({ where: { workshopId } });

      const third = await newInvoice(advanceKurus * 3);

      expect(third).toMatchObject({ status: 'PARTIALLY_PAID', paidAmount: advanceKurus });
      expect(await balance()).toBe(third.amount - advanceKurus);
      // Only the INVOICE entry was added; using the advance moves no money in the ledger.
      expect(await prisma.ledgerEntry.count({ where: { workshopId } })).toBe(entriesBefore + 1);
      const payments = (
        await api().get(`/api/payments?workshopId=${workshopId}`).set('Cookie', cookies.staff)
      ).body as { unallocatedAmount: number }[];
      expect(payments.every((p) => p.unallocatedAmount === 0)).toBe(true);
      expect(await prisma.auditLog.count({ where: { action: 'ADVANCE_APPLIED' } })).toBeGreaterThan(
        0,
      );
    });

    it('never allocates more than an invoice amount when two payments arrive at the same time', async () => {
      await settleAccount();
      const invoice = await newInvoice();

      const results = await Promise.all([pay(invoice.amount), pay(invoice.amount)]);

      expect(results.map((r) => r.status)).toEqual([201, 201]);
      const after = await invoiceById(invoice.id);
      expect(after).toMatchObject({ status: 'PAID', paidAmount: invoice.amount, openAmount: 0 });
      // One payment paid the invoice, the other one became credit.
      expect(results.map((r) => r.body.unallocatedAmount).sort((a, b) => a - b)).toEqual([
        0,
        invoice.amount,
      ]);
      expect(await balance()).toBe(-invoice.amount);
    });
  });

  describe('validation', () => {
    it.each([
      ['a negative amount', { amount: -100 }],
      ['a zero amount', { amount: 0 }],
      ['a fractional amount of kuruş', { amount: 10.5 }],
      ['an amount sent as text', { amount: '100' }],
      ['an unknown method', { method: 'BITCOIN' }],
      ['a workshop id that is not a UUID', { workshopId: 'abc' }],
      ['an unexpected field', { balance: 0 }],
    ])('returns 400 for %s', async (_label, body) => {
      const response = await pay(1_000, body).expect(400);
      expect(response.body.error.code).toBeDefined();
    });

    it('returns 400 when a required field is missing', async () => {
      await api()
        .post('/api/payments')
        .set('Cookie', cookies.staff)
        .send({ workshopId, method: 'CASH' })
        .expect(400);
    });

    it('returns 422 for a payment date in the future and records nothing', async () => {
      const before = await prisma.payment.count({ where: { workshopId } });
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const response = await pay(1_000, { receivedAt: tomorrow }).expect(422);
      expect(response.body.error.code).toBe('INVALID_PAYMENT_DATE');
      expect(await prisma.payment.count({ where: { workshopId } })).toBe(before);
    });

    it('returns 404 for a workshop that does not exist', async () => {
      await pay(1_000, { workshopId: randomUUID() }).expect(404);
    });
  });

  describe('authorization', () => {
    it('returns 401 without a login', async () => {
      await api()
        .post('/api/payments')
        .send({ workshopId, amount: 100, method: 'CASH' })
        .expect(401);
      await api().get('/api/payments').expect(401);
    });

    it('returns 403 when a workshop user tries to record a payment', async () => {
      await pay(1_000, {}, cookies.kaya).expect(403);
    });

    it("returns 403 when a workshop user opens another workshop's payment", async () => {
      const payment = await prisma.payment.findFirstOrThrow({ where: { workshopId } });
      await api().get(`/api/payments/${payment.id}`).set('Cookie', cookies.kaya).expect(403);
    });

    it("lists only the workshop user's own payments, even when another workshop is requested", async () => {
      const response = await api()
        .get(`/api/payments?workshopId=${workshopId}`)
        .set('Cookie', cookies.garage)
        .expect(200);
      expect(response.body.length).toBeGreaterThan(0);
      const kayaList = (
        await api()
          .get(`/api/payments?workshopId=${workshopId}`)
          .set('Cookie', cookies.kaya)
          .expect(200)
      ).body as { workshopId: string }[];
      expect(kayaList.every((p) => p.workshopId !== workshopId)).toBe(true);
    });

    it('lets only supplier users read the workshop list of the payment form', async () => {
      await api().get('/api/payments/workshops').set('Cookie', cookies.staff).expect(200);
      await api().get('/api/payments/workshops').set('Cookie', cookies.kaya).expect(403);
    });
  });
});
