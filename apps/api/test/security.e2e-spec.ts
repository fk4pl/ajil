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
      const response = await request(app.getHttpServer()).get('/api/orders').expect(401);
      expect(response.body.error.code).toBe('UNAUTHORIZED');
    });

    it('returns 401 for a forged or invalid token', async () => {
      await request(app.getHttpServer())
        .get('/api/orders')
        .set('Cookie', ['ajil_token=not-a-real-jwt'])
        .expect(401);
    });
  });

  describe('role-based authorization', () => {
    it('allows a workshop user to call a workshop endpoint', async () => {
      await request(app.getHttpServer())
        .get('/api/orders')
        .set('Cookie', workshopCookie)
        .expect(200);
    });

    it('returns 403 when a workshop user calls a supplier-only endpoint', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/reports/dashboard')
        .set('Cookie', workshopCookie)
        .expect(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    });

    it('allows supplier staff to call a supplier-only endpoint', async () => {
      await request(app.getHttpServer())
        .get('/api/payments/workshops')
        .set('Cookie', staffCookie)
        .expect(200);
    });
  });

  describe('security headers and error details', () => {
    it('sends the helmet security headers and hides the framework name', async () => {
      const response = await request(app.getHttpServer()).get('/api/auth/me');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBe('SAMEORIGIN');
      expect(response.headers['content-security-policy']).toBeDefined();
      expect(response.headers['x-powered-by']).toBeUndefined();
    });

    it('sets the login cookie as httpOnly and SameSite=Lax', () => {
      // The Set-Cookie header of the login in beforeAll: another login here would
      // use up the 5-per-minute login limit that the validation tests below need.
      const cookie = workshopCookie.join('; ');
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Lax/);
      // .env.test sets JWT_EXPIRES_IN="1h": the cookie must expire with the token.
      expect(cookie).toMatch(/Max-Age=3600/);
    });

    it('answers an unknown route with the standard error format only', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/does-not-exist')
        .set('Cookie', staffCookie)
        .expect(404);
      expect(Object.keys(response.body)).toEqual(['error']);
      expect(Object.keys(response.body.error).sort()).toEqual(['code', 'message']);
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
