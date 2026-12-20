import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { createTestApp, loginAs, USERS } from './helpers';

/**
 * Credit policy versions and credit limit changes against the real test
 * database. The limit tests use their own workshop; the policy tests only add
 * a version far in the future, so the policy in force (v1) stays the same for
 * the other test files.
 */
describe('Credit policy and limits (integration)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const cookies: Record<'admin' | 'staff' | 'garage', string[]> = {
    admin: [],
    staff: [],
    garage: [],
  };
  let workshopId: string;
  const api = () => request(app.getHttpServer());
  const policyValues = {
    defaultPaymentTermDays: 45,
    maxOverdueDaysBeforeHold: 10,
    dueSoonReminderDays: 5,
  };

  beforeAll(async () => {
    app = await createTestApp();
    const kaya = await prisma.user.findUniqueOrThrow({ where: { email: USERS.kaya.email } });
    const workshop = await prisma.workshop.create({
      data: {
        name: 'Credit Test Garage',
        taxNumber: `CRD-${randomUUID().slice(0, 8)}`,
        phone: '0000',
        address: 'Test',
        creditAccount: { create: { creditLimit: 10_000_000, paymentTermDays: 30 } },
      },
    });
    workshopId = workshop.id;
    const user = await prisma.user.create({
      data: {
        email: `credit-${randomUUID().slice(0, 8)}@ajil.local`,
        passwordHash: kaya.passwordHash,
        name: 'Credit Tester',
        role: 'WORKSHOP',
        workshopId,
      },
    });
    cookies.admin = await loginAs(app, USERS.admin);
    cookies.staff = await loginAs(app, USERS.staff);
    cookies.garage = await loginAs(app, { email: user.email, password: USERS.kaya.password });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('credit policy versions', () => {
    it('lists the versions with the one in force marked', async () => {
      const response = await api()
        .get('/api/credit/policies')
        .set('Cookie', cookies.staff)
        .expect(200);
      expect(response.body).toEqual(
        expect.arrayContaining([expect.objectContaining({ version: 1, active: true })]),
      );
    });

    it('saves a change as a new version and leaves the old version untouched', async () => {
      const before = await prisma.creditPolicy.findUniqueOrThrow({ where: { version: 1 } });
      const response = await api()
        .post('/api/credit/policies')
        .set('Cookie', cookies.admin)
        .send({ ...policyValues, effectiveFrom: '2099-01-01T00:00:00.000Z' })
        .expect(201);

      expect(response.body).toMatchObject({ version: 2, ...policyValues, active: false });
      expect(await prisma.creditPolicy.findUniqueOrThrow({ where: { version: 1 } })).toEqual(
        before,
      );
      const list = (await api().get('/api/credit/policies').set('Cookie', cookies.staff)).body;
      expect(list.find((p: { active: boolean }) => p.active).version).toBe(1);
    });

    it('rejects a version that would take effect in the past', async () => {
      const response = await api()
        .post('/api/credit/policies')
        .set('Cookie', cookies.admin)
        .send({ ...policyValues, effectiveFrom: '2020-01-01T00:00:00.000Z' })
        .expect(422);
      expect(response.body.error.code).toBe('POLICY_RETROACTIVE');
    });

    it('rejects a version that starts before the latest scheduled version', async () => {
      const response = await api()
        .post('/api/credit/policies')
        .set('Cookie', cookies.admin)
        .send(policyValues) // "now" is before the version scheduled for 2099
        .expect(422);
      expect(response.body.error.code).toBe('POLICY_ORDER');
    });

    it('returns 400 for a negative or missing value', async () => {
      await api()
        .post('/api/credit/policies')
        .set('Cookie', cookies.admin)
        .send({ ...policyValues, dueSoonReminderDays: -1 })
        .expect(400);
      await api()
        .post('/api/credit/policies')
        .set('Cookie', cookies.admin)
        .send({ defaultPaymentTermDays: 30 })
        .expect(400);
    });

    it('returns 403 when supplier staff tries to add a version', async () => {
      await api()
        .post('/api/credit/policies')
        .set('Cookie', cookies.staff)
        .send(policyValues)
        .expect(403);
    });
  });

  describe('workshop status', () => {
    const setStatus = (status: string, reason: string, cookie = cookies.admin) =>
      api()
        .patch(`/api/credit/accounts/${workshopId}/status`)
        .set('Cookie', cookie)
        .send({ status, reason });

    it('puts a workshop ON_HOLD with a reason, so AccountStatusRule rejects its next order', async () => {
      const response = await setStatus('ON_HOLD', 'Cheque bounced').expect(200);
      expect(response.body).toMatchObject({
        workshopId,
        oldStatus: 'ACTIVE',
        newStatus: 'ON_HOLD',
        reason: 'Cheque bounced',
      });
      const audit = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'WORKSHOP_STATUS_CHANGED', entityId: workshopId },
      });
      expect(audit.data).toMatchObject({ newStatus: 'ON_HOLD', reason: 'Cheque bounced' });

      try {
        const product = await prisma.product.findFirstOrThrow({
          where: { active: true },
          orderBy: { unitPrice: 'asc' },
        });
        const order = (
          await api()
            .post('/api/orders')
            .set('Cookie', cookies.garage)
            .send({ lines: [{ productId: product.id, quantity: 1 }] })
            .expect(201)
        ).body;
        const decision = await api()
          .post(`/api/orders/${order.id}/approve`)
          .set('Cookie', cookies.staff)
          .expect(200);

        expect(decision.body.status).toBe('REJECTED');
        expect(decision.body.rejectionReason).toMatch(/ON_HOLD/);
        expect(decision.body.creditCheckSnapshot.rules).toContainEqual(
          expect.objectContaining({ rule: 'AccountStatusRule', passed: false }),
        );
      } finally {
        await setStatus('ACTIVE', 'Cheque cleared').expect(200);
      }
    });

    it('rejects setting the status the workshop already has (422)', async () => {
      const response = await setStatus('ACTIVE', 'Already active').expect(422);
      expect(response.body.error.code).toBe('STATUS_UNCHANGED');
    });

    it('returns 400 for an unknown status or a missing reason', async () => {
      await setStatus('FROZEN', 'Unknown status').expect(400);
      await api()
        .patch(`/api/credit/accounts/${workshopId}/status`)
        .set('Cookie', cookies.admin)
        .send({ status: 'BLOCKED' })
        .expect(400);
    });

    it('returns 403 when supplier staff or a workshop user tries to change the status', async () => {
      await setStatus('BLOCKED', 'Not allowed', cookies.staff).expect(403);
      await setStatus('BLOCKED', 'Not allowed', cookies.garage).expect(403);
    });
  });

  describe('credit limit changes', () => {
    it('changes the limit and records the old value, the reason and who changed it', async () => {
      const response = await api()
        .patch(`/api/credit/accounts/${workshopId}/limit`)
        .set('Cookie', cookies.admin)
        .send({ newLimit: 12_000_000, reason: 'Good payment record' })
        .expect(200);

      expect(response.body).toMatchObject({
        workshopId,
        oldLimit: 10_000_000,
        newLimit: 12_000_000,
        reason: 'Good payment record',
        changedByName: expect.stringContaining('Admin'),
      });
      const account = await prisma.creditAccount.findUniqueOrThrow({ where: { workshopId } });
      expect(account.creditLimit).toBe(12_000_000);
      const history = await api()
        .get(`/api/credit/accounts/${workshopId}/limit-history`)
        .set('Cookie', cookies.staff)
        .expect(200);
      expect(history.body[0]).toMatchObject({ oldLimit: 10_000_000, newLimit: 12_000_000 });
      expect(
        await prisma.auditLog.count({
          where: { action: 'CREDIT_LIMIT_CHANGED', entityId: account.id },
        }),
      ).toBe(1);
    });

    it('does not change existing invoices; the new limit applies to later credit checks', async () => {
      const product = await prisma.product.findFirstOrThrow({
        where: { active: true },
        orderBy: { unitPrice: 'asc' },
      });
      const place = async () =>
        (
          await api()
            .post('/api/orders')
            .set('Cookie', cookies.garage)
            .send({ lines: [{ productId: product.id, quantity: 1 }] })
            .expect(201)
        ).body;
      const first = await place();
      await api().post(`/api/orders/${first.id}/approve`).set('Cookie', cookies.staff).expect(200);
      await api().post(`/api/orders/${first.id}/deliver`).set('Cookie', cookies.staff).expect(200);
      const invoice = await prisma.invoice.findFirstOrThrow({ where: { orderId: first.id } });

      // Lower the limit below what the workshop already owes.
      await api()
        .patch(`/api/credit/accounts/${workshopId}/limit`)
        .set('Cookie', cookies.admin)
        .send({ newLimit: 1, reason: 'Risk review' })
        .expect(200);

      const after = await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
      expect(after.dueDate).toEqual(invoice.dueDate);
      expect(after.amount).toBe(invoice.amount);

      const second = await place();
      const decision = await api()
        .post(`/api/orders/${second.id}/approve`)
        .set('Cookie', cookies.staff)
        .expect(200);
      expect(decision.body.status).toBe('REJECTED');
      expect(decision.body.creditCheckSnapshot.limit).toBe(1);
    });

    it('rejects a change that keeps both the limit and the payment term', async () => {
      const response = await api()
        .patch(`/api/credit/accounts/${workshopId}/limit`)
        .set('Cookie', cookies.admin)
        .send({ newLimit: 1, reason: 'Same again' })
        .expect(422);
      expect(response.body.error.code).toBe('TERMS_UNCHANGED');
    });

    it('changes the payment term with a reason and keeps the old and new term in the history', async () => {
      await api()
        .patch(`/api/credit/accounts/${workshopId}/limit`)
        .set('Cookie', cookies.admin)
        .send({ newLimit: 1, paymentTermDays: 60, reason: 'Longer term agreed' })
        .expect(200);

      const account = await prisma.creditAccount.findUniqueOrThrow({ where: { workshopId } });
      expect(account.paymentTermDays).toBe(60);
      const history = await api()
        .get(`/api/credit/accounts/${workshopId}/limit-history`)
        .set('Cookie', cookies.staff)
        .expect(200);
      expect(history.body[0]).toMatchObject({
        oldLimit: 1,
        newLimit: 1,
        oldPaymentTermDays: 30,
        newPaymentTermDays: 60,
        reason: 'Longer term agreed',
      });
    });

    it('returns 400 for a payment term outside 0–365 days', async () => {
      await api()
        .patch(`/api/credit/accounts/${workshopId}/limit`)
        .set('Cookie', cookies.admin)
        .send({ newLimit: 1, paymentTermDays: 400, reason: 'Too long' })
        .expect(400);
    });

    it('returns 400 for a negative limit or a missing reason', async () => {
      await api()
        .patch(`/api/credit/accounts/${workshopId}/limit`)
        .set('Cookie', cookies.admin)
        .send({ newLimit: -100, reason: 'Negative' })
        .expect(400);
      await api()
        .patch(`/api/credit/accounts/${workshopId}/limit`)
        .set('Cookie', cookies.admin)
        .send({ newLimit: 5_000 })
        .expect(400);
    });

    it('returns 404 for a workshop without a credit account', async () => {
      await api()
        .patch(`/api/credit/accounts/${randomUUID()}/limit`)
        .set('Cookie', cookies.admin)
        .send({ newLimit: 5_000, reason: 'Unknown' })
        .expect(404);
    });

    it('returns 403 for staff changing a limit and for a workshop reading the history', async () => {
      await api()
        .patch(`/api/credit/accounts/${workshopId}/limit`)
        .set('Cookie', cookies.staff)
        .send({ newLimit: 5_000, reason: 'Not allowed' })
        .expect(403);
      await api()
        .get(`/api/credit/accounts/${workshopId}/limit-history`)
        .set('Cookie', cookies.garage)
        .expect(403);
    });
  });
});
