import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, loginAs, USERS } from './helpers';

describe('Security and validation (integration)', () => {
  let app: INestApplication;
  let workshopCookie: string[];
  let staffCookie: string[];

  beforeAll(async () => {
    app = await createTestApp();
    workshopCookie = await loginAs(app, USERS.demir);
    staffCookie = await loginAs(app, USERS.staff);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('authentication', () => {
    it('returns 401 for a protected endpoint without a cookie', async () => {
      const response = await request(app.getHttpServer()).get('/api/orders/status').expect(401);
      expect(response.body.error.code).toBe('UNAUTHORIZED');
    });

    it('returns 401 for a forged or invalid token', async () => {
      await request(app.getHttpServer())
        .get('/api/orders/status')
        .set('Cookie', ['ajil_token=not-a-real-jwt'])
        .expect(401);
    });
  });

  describe('role-based authorization', () => {
    it('allows a workshop user to call a workshop endpoint', async () => {
      await request(app.getHttpServer())
        .get('/api/orders/status')
        .set('Cookie', workshopCookie)
        .expect(200);
    });

    it('returns 403 when a workshop user calls a supplier-only endpoint', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/reports/status')
        .set('Cookie', workshopCookie)
        .expect(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    });

    it('allows supplier staff to call a supplier-only endpoint', async () => {
      await request(app.getHttpServer())
        .get('/api/payments/status')
        .set('Cookie', staffCookie)
        .expect(200);
    });
  });

  describe('input validation', () => {
    it('returns 400 when a required field is missing', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: USERS.kaya.email })
        .expect(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(response.body.error.message).toContain('password');
    });

    it('returns 400 for an invalid email format', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'not-an-email', password: 'x' })
        .expect(400);
    });

    it('returns 400 when unknown fields are sent (forbidNonWhitelisted)', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ ...USERS.kaya, role: 'SUPPLIER_ADMIN' })
        .expect(400);
      expect(response.body.error.message).toContain('role');
    });
  });
});
