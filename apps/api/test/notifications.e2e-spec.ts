import { INestApplication } from '@nestjs/common';
import { PrismaClient, Role } from '@prisma/client';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { createTestApp, loginAs, USERS } from './helpers';

/**
 * Notifications and the daily reminder job against the real test database.
 * The job is started through the admin endpoint (the demo button); the cron
 * schedule itself is turned off in tests. The tests use their own workshop,
 * so they control exactly which invoices are paid, due soon and overdue.
 */
describe('Notifications and reminders (integration)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const cookies: Record<'admin' | 'staff' | 'kaya' | 'garage', string[]> = {
    admin: [],
    staff: [],
    kaya: [],
    garage: [],
  };
  let workshopId: string;
  let garageUserId: string;
  let product: { id: string; unitPrice: number };
  const invoices: Record<'paidByAdvance' | 'dueSoon' | 'overdue', string> = {
    paidByAdvance: '',
    dueSoon: '',
    overdue: '',
  };
  const api = () => request(app.getHttpServer());

  /** Place, approve and deliver a one-item order; returns the new invoice. */
  async function deliveredInvoice() {
    const order = (
      await api()
        .post('/api/orders')
        .set('Cookie', cookies.garage)
        .send({ lines: [{ productId: product.id, quantity: 1 }] })
        .expect(201)
    ).body;
    await api().post(`/api/orders/${order.id}/approve`).set('Cookie', cookies.staff).expect(200);
    await api().post(`/api/orders/${order.id}/deliver`).set('Cookie', cookies.staff).expect(200);
    const list = (
      await api().get(`/api/invoices?workshopId=${workshopId}`).set('Cookie', cookies.staff)
    ).body as { id: string; orderId: string; status: string; openAmount: number }[];
    return list.find((invoice) => invoice.orderId === order.id)!;
  }

  const runReminders = (cookie: string[]) =>
    api().post('/api/notifications/reminders/run').set('Cookie', cookie);

  const garageNotifications = async () =>
    (await api().get('/api/notifications').set('Cookie', cookies.garage).expect(200)).body as {
      id: string;
      type: string;
      relatedInvoiceId: string | null;
      readAt: string | null;
      message: string;
    }[];

  beforeAll(async () => {
    app = await createTestApp();
    const kaya = await prisma.user.findUniqueOrThrow({ where: { email: USERS.kaya.email } });
    const workshop = await prisma.workshop.create({
      data: {
        name: 'Reminders Test Garage',
        taxNumber: `REM-${randomUUID().slice(0, 8)}`,
        phone: '0000',
        address: 'Test',
        // Due one day after delivery: inside the policy's 3-day reminder window.
        creditAccount: { create: { creditLimit: 100_000_000, paymentTermDays: 1 } },
      },
    });
    workshopId = workshop.id;
    const user = await prisma.user.create({
      data: {
        email: `reminders-${randomUUID().slice(0, 8)}@ajil.local`,
        passwordHash: kaya.passwordHash,
        name: 'Reminders Tester',
        role: Role.WORKSHOP,
        workshopId,
      },
    });
    garageUserId = user.id;
    product = await prisma.product.findFirstOrThrow({
      where: { active: true },
      orderBy: { unitPrice: 'asc' },
    });

    cookies.admin = await loginAs(app, USERS.admin);
    cookies.staff = await loginAs(app, USERS.staff);
    cookies.kaya = await loginAs(app, USERS.kaya);
    cookies.garage = await loginAs(app, { email: user.email, password: USERS.kaya.password });

    // 1. An advance first, then an invoice: the advance pays it in full on delivery.
    await api()
      .post('/api/payments')
      .set('Cookie', cookies.staff)
      .send({ workshopId, amount: product.unitPrice, method: 'CASH', reference: 'Advance' })
      .expect(201);
    const paid = await deliveredInvoice();
    expect(paid).toMatchObject({ status: 'PAID', openAmount: 0 });
    invoices.paidByAdvance = paid.id;

    // 2. No advance left: this invoice stays open and is due tomorrow.
    invoices.dueSoon = (await deliveredInvoice()).id;

    // 3. With a 0-day term the invoice is past due right after delivery.
    await prisma.creditAccount.update({ where: { workshopId }, data: { paymentTermDays: 0 } });
    invoices.overdue = (await deliveredInvoice()).id;

    // Only the reminders are under test: drop the "invoice issued" messages of the setup.
    await prisma.notification.deleteMany({ where: { userId: garageUserId } });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('running the reminder job', () => {
    it('lets an admin run the job and reports what it did', async () => {
      const response = await runReminders(cookies.admin).expect(200);
      expect(response.body).toMatchObject({
        date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        policyVersion: 1,
        dueSoonReminderDays: 3,
      });
      expect(response.body.notificationsCreated).toBeGreaterThanOrEqual(2);
    });

    it('sends a due-soon reminder and an overdue reminder to the workshop user', async () => {
      const list = await garageNotifications();
      expect(list).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: 'INVOICE_DUE_SOON',
            relatedInvoiceId: invoices.dueSoon,
            message: expect.stringMatching(/is due tomorrow/),
          }),
          expect.objectContaining({
            type: 'INVOICE_OVERDUE',
            relatedInvoiceId: invoices.overdue,
          }),
        ]),
      );
    });

    it('sends no reminder for an invoice paid by an advance', async () => {
      const list = await garageNotifications();
      expect(list.filter((n) => n.relatedInvoiceId === invoices.paidByAdvance)).toEqual([]);
      expect(list).toHaveLength(2);
    });

    it('creates no duplicate reminders when the job runs again on the same day', async () => {
      const second = await runReminders(cookies.admin).expect(200);
      expect(second.body.notificationsCreated).toBe(0);
      expect(await garageNotifications()).toHaveLength(2);
    });

    it('stores a per-user dedup key with the Istanbul date', async () => {
      const row = await prisma.notification.findFirstOrThrow({
        where: { userId: garageUserId, relatedInvoiceId: invoices.dueSoon },
      });
      const istanbulToday = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Istanbul',
      }).format(new Date());
      expect(row.dedupKey).toBe(
        `INVOICE_DUE_SOON:${invoices.dueSoon}:${istanbulToday}:${garageUserId}`,
      );
    });

    it('records the manual run with the admin as actor in the audit log', async () => {
      const admin = await prisma.user.findUniqueOrThrow({ where: { email: USERS.admin.email } });
      const audit = await prisma.auditLog.findFirst({
        where: { action: 'REMINDER_JOB_RUN_MANUALLY', actorId: admin.id },
        orderBy: { createdAt: 'desc' },
      });
      expect(audit).toMatchObject({ entityType: 'ReminderJob' });
    });

    it('returns 403 when supplier staff or a workshop user tries to run the job', async () => {
      const staff = await runReminders(cookies.staff).expect(403);
      expect(staff.body.error.code).toBe('FORBIDDEN');
      await runReminders(cookies.garage).expect(403);
    });

    it('returns 401 when the job is started without logging in', async () => {
      await api().post('/api/notifications/reminders/run').expect(401);
    });
  });

  describe('reading notifications', () => {
    it("never shows a workshop another workshop's notifications", async () => {
      const kayaList = (
        await api().get('/api/notifications').set('Cookie', cookies.kaya).expect(200)
      ).body as { relatedInvoiceId: string | null }[];
      const ours = Object.values(invoices);
      expect(kayaList.some((n) => ours.includes(n.relatedInvoiceId ?? ''))).toBe(false);
    });

    it('marks the own notification as read', async () => {
      const [first] = await garageNotifications();
      await api()
        .patch(`/api/notifications/${first.id}/read`)
        .set('Cookie', cookies.garage)
        .expect(204);
      const after = (await garageNotifications()).find((n) => n.id === first.id)!;
      expect(after.readAt).not.toBeNull();
    });

    it("returns 404 when marking another user's notification and leaves it unread", async () => {
      const unread = (await garageNotifications()).find((n) => n.readAt === null)!;
      const response = await api()
        .patch(`/api/notifications/${unread.id}/read`)
        .set('Cookie', cookies.kaya)
        .expect(404);
      expect(response.body.error.code).toBeDefined();
      const row = await prisma.notification.findUniqueOrThrow({ where: { id: unread.id } });
      expect(row.readAt).toBeNull();
    });

    it('returns 400 for an id that is not a UUID', async () => {
      await api()
        .patch('/api/notifications/not-a-uuid/read')
        .set('Cookie', cookies.garage)
        .expect(400);
    });

    it('returns 401 without logging in', async () => {
      await api().get('/api/notifications').expect(401);
    });
  });
});
