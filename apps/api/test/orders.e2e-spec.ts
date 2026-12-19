import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { createTestApp, loginAs, USERS } from './helpers';

interface Product {
  id: string;
  sku: string;
  unitPrice: number;
  active: boolean;
}

/**
 * Orders and the credit check against the real test database.
 * Amounts are computed from the live credit preview, so the tests do not
 * depend on the exact seed numbers or on what other test files changed.
 */
describe('Orders and credit approval (integration)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const cookies: Record<'staff' | 'kaya' | 'demir' | 'yildiz', string[]> = {
    staff: [],
    kaya: [],
    demir: [],
    yildiz: [],
  };
  let products: Product[];
  const api = () => request(app.getHttpServer());

  /** Cheapest active product, so quantities can be tuned finely. */
  const cheapest = () => [...products].sort((a, b) => a.unitPrice - b.unitPrice)[0];

  async function placeOrder(cookie: string[], lines: { productId: string; quantity: number }[]) {
    const response = await api().post('/api/orders').set('Cookie', cookie).send({ lines });
    expect(response.status).toBe(201);
    return response.body;
  }

  async function available(cookie: string[]): Promise<number> {
    const response = await api()
      .get('/api/orders/credit-preview')
      .set('Cookie', cookie)
      .expect(200);
    return response.body.available;
  }

  /** Smallest quantity of `product` whose total is strictly above `amount`. */
  const quantityAbove = (amount: number, product: Product) =>
    Math.floor(amount / product.unitPrice) + 1;

  beforeAll(async () => {
    app = await createTestApp();
    cookies.staff = await loginAs(app, USERS.staff);
    cookies.kaya = await loginAs(app, USERS.kaya);
    cookies.demir = await loginAs(app, USERS.demir);
    cookies.yildiz = await loginAs(app, USERS.yildiz);
    products = (await api().get('/api/catalog/products').set('Cookie', cookies.kaya).expect(200))
      .body;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  describe('placing an order', () => {
    it('creates a pending order with prices taken from the catalogue', async () => {
      const [a, b] = products;
      const order = await placeOrder(cookies.kaya, [
        { productId: a.id, quantity: 2 },
        { productId: b.id, quantity: 1 },
      ]);
      expect(order.status).toBe('PENDING_APPROVAL');
      expect(order.totalAmount).toBe(a.unitPrice * 2 + b.unitPrice);
      expect(order.lines[0]).toMatchObject({ productId: a.id, unitPrice: a.unitPrice });

      const audit = await prisma.auditLog.findFirst({
        where: { entityId: order.id, action: 'ORDER_PLACED' },
      });
      expect(audit).not.toBeNull();
    });

    it.each([
      ['a negative quantity', { lines: [{ productId: 'PRODUCT', quantity: -1 }] }],
      ['a missing quantity', { lines: [{ productId: 'PRODUCT' }] }],
      ['an empty order', { lines: [] }],
      ['a missing lines field', {}],
    ])('returns 400 for %s', async (_label, body) => {
      const json = JSON.parse(JSON.stringify(body).replace('PRODUCT', products[0].id));
      const response = await api().post('/api/orders').set('Cookie', cookies.kaya).send(json);
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('returns 422 for an order total too large to store, instead of a database error', async () => {
      const priciest = [...products].sort((a, b) => b.unitPrice - a.unitPrice)[0];
      expect(priciest.unitPrice * 10_000).toBeGreaterThan(2_147_483_647); // the int column limit
      const response = await api()
        .post('/api/orders')
        .set('Cookie', cookies.kaya)
        .send({ lines: [{ productId: priciest.id, quantity: 10_000 }] })
        .expect(422);
      expect(response.body.error.code).toBe('ORDER_TOO_LARGE');
    });

    it('returns 422 for a discontinued product', async () => {
      const inactive = await prisma.product.findFirstOrThrow({ where: { active: false } });
      const response = await api()
        .post('/api/orders')
        .set('Cookie', cookies.kaya)
        .send({ lines: [{ productId: inactive.id, quantity: 1 }] })
        .expect(422);
      expect(response.body.error.code).toBe('PRODUCT_INACTIVE');
    });

    it('returns 403 when supplier staff try to place an order', async () => {
      await api()
        .post('/api/orders')
        .set('Cookie', cookies.staff)
        .send({ lines: [{ productId: products[0].id, quantity: 1 }] })
        .expect(403);
    });

    it('shows the workshop its available credit before ordering', async () => {
      const response = await api()
        .get('/api/orders/credit-preview')
        .set('Cookie', cookies.yildiz)
        .expect(200);
      const {
        limit,
        exposure,
        available: avail,
        ledgerBalance,
        approvedNotDelivered,
      } = response.body;
      expect(limit).toBe(5_000_000); // 50,000 TRY in kuruş
      expect(exposure).toBe(ledgerBalance + approvedNotDelivered);
      expect(avail).toBe(limit - exposure);
    });
  });

  describe('approval with the credit check', () => {
    it('approves when the limit is sufficient and stores an explainable snapshot', async () => {
      const order = await placeOrder(cookies.kaya, [{ productId: cheapest().id, quantity: 1 }]);
      const response = await api()
        .post(`/api/orders/${order.id}/approve`)
        .set('Cookie', cookies.staff)
        .expect(200);

      expect(response.body.status).toBe('APPROVED');
      const snapshot = response.body.creditCheckSnapshot;
      expect(snapshot).toMatchObject({ orderTotal: order.totalAmount, policyVersion: 1 });
      expect(snapshot.available).toBe(snapshot.limit - snapshot.exposure);
      expect(snapshot.rules.map((r: { rule: string }) => r.rule)).toEqual([
        'AccountStatusRule',
        'OverdueInvoiceRule',
        'CreditLimitRule',
      ]);
      expect(snapshot.rules.every((r: { passed: boolean }) => r.passed)).toBe(true);

      const row = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(row.decidedById).not.toBeNull();
      expect(row.policyVersion).toBe(1);
    });

    it('rejects an order above the available credit with an explained reason', async () => {
      const product = cheapest();
      const quantity = quantityAbove(await available(cookies.yildiz), product);
      const order = await placeOrder(cookies.yildiz, [{ productId: product.id, quantity }]);

      const response = await api()
        .post(`/api/orders/${order.id}/approve`)
        .set('Cookie', cookies.staff)
        .expect(200);

      expect(response.body.status).toBe('REJECTED');
      expect(response.body.rejectionReason).toMatch(/exceeds the available credit/);
      const limitRule = response.body.creditCheckSnapshot.rules.find(
        (r: { rule: string }) => r.rule === 'CreditLimitRule',
      );
      expect(limitRule.passed).toBe(false);
    });

    it('rejects a workshop that has a seriously overdue invoice', async () => {
      const order = await placeOrder(cookies.demir, [{ productId: cheapest().id, quantity: 1 }]);
      const response = await api()
        .post(`/api/orders/${order.id}/approve`)
        .set('Cookie', cookies.staff)
        .expect(200);

      expect(response.body.status).toBe('REJECTED');
      expect(response.body.rejectionReason).toMatch(/days overdue/);
      expect(response.body.creditCheckSnapshot.oldestOverdueDays).toBeGreaterThan(
        response.body.creditCheckSnapshot.maxOverdueDaysBeforeHold,
      );
    });

    it('does not let two simultaneous approvals jointly exceed the limit', async () => {
      // Two orders that each fit into the available credit, but not together.
      const product = cheapest();
      const free = await available(cookies.kaya);
      const quantity = Math.floor((free * 0.6) / product.unitPrice);
      expect(quantity * product.unitPrice).toBeLessThanOrEqual(free);
      expect(2 * quantity * product.unitPrice).toBeGreaterThan(free);

      const first = await placeOrder(cookies.kaya, [{ productId: product.id, quantity }]);
      const second = await placeOrder(cookies.kaya, [{ productId: product.id, quantity }]);

      const results = await Promise.all([
        api().post(`/api/orders/${first.id}/approve`).set('Cookie', cookies.staff),
        api().post(`/api/orders/${second.id}/approve`).set('Cookie', cookies.staff),
      ]);

      expect(results.map((r) => r.status)).toEqual([200, 200]);
      expect(results.map((r) => r.body.status).sort()).toEqual(['APPROVED', 'REJECTED']);
      expect(await available(cookies.kaya)).toBeGreaterThanOrEqual(0);
    });

    it('lets staff reject an order manually with a reason', async () => {
      const order = await placeOrder(cookies.kaya, [{ productId: cheapest().id, quantity: 1 }]);
      const response = await api()
        .post(`/api/orders/${order.id}/reject`)
        .set('Cookie', cookies.staff)
        .send({ reason: 'Part is out of stock' })
        .expect(200);
      expect(response.body).toMatchObject({
        status: 'REJECTED',
        rejectionReason: 'Part is out of stock',
      });
      expect(response.body.creditCheckSnapshot).not.toBeNull();
    });

    it('returns 400 for a manual rejection without a reason', async () => {
      const order = await placeOrder(cookies.kaya, [{ productId: cheapest().id, quantity: 1 }]);
      await api()
        .post(`/api/orders/${order.id}/reject`)
        .set('Cookie', cookies.staff)
        .send({})
        .expect(400);
    });

    it('returns 409 when approving an order that was already rejected', async () => {
      const order = await placeOrder(cookies.demir, [{ productId: cheapest().id, quantity: 1 }]);
      await api().post(`/api/orders/${order.id}/approve`).set('Cookie', cookies.staff).expect(200);
      const response = await api()
        .post(`/api/orders/${order.id}/approve`)
        .set('Cookie', cookies.staff)
        .expect(409);
      expect(response.body.error.code).toBe('ILLEGAL_ORDER_TRANSITION');
    });

    it('returns 403 when a workshop tries to approve an order', async () => {
      const order = await placeOrder(cookies.kaya, [{ productId: cheapest().id, quantity: 1 }]);
      await api().post(`/api/orders/${order.id}/approve`).set('Cookie', cookies.kaya).expect(403);
    });

    it('shows staff a rule-by-rule credit check for a pending order without deciding', async () => {
      const order = await placeOrder(cookies.kaya, [{ productId: cheapest().id, quantity: 1 }]);
      const response = await api()
        .get(`/api/orders/${order.id}/credit-check`)
        .set('Cookie', cookies.staff)
        .expect(200);
      expect(response.body.rules).toHaveLength(3);
      const row = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(row.status).toBe('PENDING_APPROVAL');
    });
  });

  describe('cancellation and access control', () => {
    it('lets the workshop cancel its own pending order', async () => {
      const order = await placeOrder(cookies.kaya, [{ productId: cheapest().id, quantity: 1 }]);
      const response = await api()
        .post(`/api/orders/${order.id}/cancel`)
        .set('Cookie', cookies.kaya)
        .expect(200);
      expect(response.body.status).toBe('CANCELLED');
    });

    it('returns 409 when cancelling an approved order', async () => {
      const order = await placeOrder(cookies.kaya, [{ productId: cheapest().id, quantity: 1 }]);
      await api().post(`/api/orders/${order.id}/approve`).set('Cookie', cookies.staff).expect(200);
      await api().post(`/api/orders/${order.id}/cancel`).set('Cookie', cookies.kaya).expect(409);
    });

    it("returns 403 when a workshop opens or cancels another workshop's order", async () => {
      const order = await placeOrder(cookies.kaya, [{ productId: cheapest().id, quantity: 1 }]);
      await api().get(`/api/orders/${order.id}`).set('Cookie', cookies.demir).expect(403);
      await api().post(`/api/orders/${order.id}/cancel`).set('Cookie', cookies.demir).expect(403);
    });

    it("lists only the workshop's own orders", async () => {
      const kaya = await prisma.user.findUniqueOrThrow({ where: { email: USERS.kaya.email } });
      const response = await api().get('/api/orders').set('Cookie', cookies.kaya).expect(200);
      expect(response.body.length).toBeGreaterThan(0);
      expect(
        response.body.every((o: { workshopId: string }) => o.workshopId === kaya.workshopId),
      ).toBe(true);
    });

    it('lets the supplier list pending orders of all workshops', async () => {
      const demirOrder = await placeOrder(cookies.demir, [
        { productId: cheapest().id, quantity: 1 },
      ]);
      const kayaOrder = await placeOrder(cookies.kaya, [{ productId: cheapest().id, quantity: 1 }]);
      const response = await api()
        .get('/api/orders?status=PENDING_APPROVAL')
        .set('Cookie', cookies.staff)
        .expect(200);
      const statuses = new Set(response.body.map((o: { status: string }) => o.status));
      expect([...statuses]).toEqual(['PENDING_APPROVAL']);
      const ids = response.body.map((o: { id: string }) => o.id);
      expect(ids).toEqual(expect.arrayContaining([demirOrder.id, kayaOrder.id]));
    });

    it('returns 401 for orders without a login', async () => {
      await api().get('/api/orders').expect(401);
    });

    it('returns 404 for an order that does not exist', async () => {
      await api()
        .get('/api/orders/00000000-0000-4000-8000-000000000000')
        .set('Cookie', cookies.staff)
        .expect(404);
    });
  });
});
