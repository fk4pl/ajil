import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { createTestApp, loginAs, USERS } from './helpers';

/**
 * User management by the supplier admin against the real test database:
 * opening a workshop (workshop + credit account + login in one transaction),
 * adding staff, the user list, and the 400 / 401 / 403 / 409 cases.
 * At most 5 logins happen here (the login rate limit).
 */
describe('User management (integration)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const cookies: Record<'admin' | 'staff' | 'kaya', string[]> = { admin: [], staff: [], kaya: [] };
  const api = () => request(app.getHttpServer());

  const newWorkshop = {
    workshopName: 'Ozturk Oto Elektrik',
    taxNumber: '9988776655',
    phone: '+90 212 555 40 40',
    address: 'Ikitelli, Istanbul',
    creditLimit: 2_500_000,
    email: 'ozturk@ajil.local',
    userName: 'Ali Ozturk',
    password: 'Workshop123!',
  };
  const createWorkshop = (body: object, cookie = cookies.admin) =>
    api().post('/api/users/workshops').set('Cookie', cookie).send(body);

  beforeAll(async () => {
    app = await createTestApp();
    cookies.admin = await loginAs(app, USERS.admin);
    cookies.staff = await loginAs(app, USERS.staff);
    cookies.kaya = await loginAs(app, USERS.kaya);
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('opening a workshop', () => {
    it('creates the workshop, its credit account and its login user together', async () => {
      const policyInForce = await prisma.creditPolicy.findFirstOrThrow({
        where: { effectiveFrom: { lte: new Date() } },
        orderBy: { version: 'desc' },
      });

      const response = await createWorkshop(newWorkshop).expect(201);

      expect(response.body).toMatchObject({
        workshopName: 'Ozturk Oto Elektrik',
        creditLimit: 2_500_000,
        paymentTermDays: policyInForce.defaultPaymentTermDays,
        policyVersion: policyInForce.version,
        user: { email: 'ozturk@ajil.local', role: 'WORKSHOP', workshopName: 'Ozturk Oto Elektrik' },
      });
      const { workshopId } = response.body;
      const account = await prisma.creditAccount.findUniqueOrThrow({ where: { workshopId } });
      expect(account).toMatchObject({
        creditLimit: 2_500_000,
        paymentTermDays: policyInForce.defaultPaymentTermDays,
      });
      const history = await prisma.creditLimitChange.findMany({ where: { workshopId } });
      expect(history).toEqual([expect.objectContaining({ oldLimit: 0, newLimit: 2_500_000 })]);
      const actions = (
        await prisma.auditLog.findMany({
          where: { action: { in: ['WORKSHOP_CREATED', 'USER_CREATED'] } },
        })
      ).map((a) => a.action);
      expect(actions).toEqual(expect.arrayContaining(['WORKSHOP_CREATED', 'USER_CREATED']));
    });

    it('lets the new workshop user log in and see its available credit', async () => {
      const cookie = await loginAs(app, {
        email: newWorkshop.email,
        password: newWorkshop.password,
      });
      const preview = await api()
        .get('/api/orders/credit-preview')
        .set('Cookie', cookie)
        .expect(200);
      expect(preview.body).toMatchObject({
        limit: 2_500_000,
        ledgerBalance: 0,
        available: 2_500_000,
      });
    });

    it('returns 409 for a tax number that is already used and creates nothing', async () => {
      const before = await prisma.workshop.count();
      const response = await createWorkshop({ ...newWorkshop, email: 'other@ajil.local' }).expect(
        409,
      );
      expect(response.body.error.code).toBe('TAX_NUMBER_TAKEN');
      expect(await prisma.workshop.count()).toBe(before);
      expect(await prisma.user.count({ where: { email: 'other@ajil.local' } })).toBe(0);
    });

    it('returns 409 for an email that is already used and creates no workshop', async () => {
      const before = await prisma.workshop.count();
      const response = await createWorkshop({
        ...newWorkshop,
        taxNumber: '1122334455',
        email: USERS.kaya.email,
      }).expect(409);
      expect(response.body.error.code).toBe('EMAIL_TAKEN');
      expect(await prisma.workshop.count()).toBe(before);
    });

    it.each([
      ['a short password', { password: 'short' }],
      ['a tax number that is not 10 or 11 digits', { taxNumber: '12AB' }],
      ['a negative credit limit', { creditLimit: -1 }],
      ['an invalid email', { email: 'not-an-email' }],
      ['an unexpected field', { role: 'SUPPLIER_ADMIN' }],
    ])('returns 400 for %s', async (_label, change) => {
      const response = await createWorkshop({
        ...newWorkshop,
        taxNumber: '5566778899',
        email: 'invalid@ajil.local',
        ...change,
      }).expect(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('staff users and the user list', () => {
    it('adds a staff user, who appears in the list without a password hash', async () => {
      const created = await api()
        .post('/api/users/staff')
        .set('Cookie', cookies.admin)
        .send({ email: 'Second.Staff@ajil.local', name: 'Second Staff', password: 'Staff123!' })
        .expect(201);
      expect(created.body).toMatchObject({
        email: 'second.staff@ajil.local', // stored in lower case, as the login reads it
        role: 'SUPPLIER_STAFF',
        workshopId: null,
      });

      const list = await api().get('/api/users').set('Cookie', cookies.admin).expect(200);
      expect(list.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ email: 'second.staff@ajil.local', role: 'SUPPLIER_STAFF' }),
          expect.objectContaining({ email: USERS.kaya.email, workshopName: 'Kaya Fren Debriyaj' }),
        ]),
      );
      expect(JSON.stringify(list.body)).not.toContain('passwordHash');
    });

    it('returns 409 for a staff email that is already used', async () => {
      const response = await api()
        .post('/api/users/staff')
        .set('Cookie', cookies.admin)
        .send({ email: USERS.staff.email, name: 'Duplicate', password: 'Staff123!' })
        .expect(409);
      expect(response.body.error.code).toBe('EMAIL_TAKEN');
    });
  });

  describe('authorization', () => {
    it('returns 403 when supplier staff or a workshop user manages users', async () => {
      await api().get('/api/users').set('Cookie', cookies.staff).expect(403);
      await api()
        .post('/api/users/staff')
        .set('Cookie', cookies.staff)
        .send({ email: 'x@ajil.local', name: 'X', password: 'Staff123!' })
        .expect(403);
      await createWorkshop(
        { ...newWorkshop, taxNumber: '6677889900', email: 'y@ajil.local' },
        cookies.kaya,
      ).expect(403);
      expect(
        await prisma.user.count({ where: { email: { in: ['x@ajil.local', 'y@ajil.local'] } } }),
      ).toBe(0);
    });

    it('returns 401 without a login', async () => {
      await api().get('/api/users').expect(401);
    });
  });
});
