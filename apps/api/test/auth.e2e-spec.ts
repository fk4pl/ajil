import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, loginAs, USERS } from './helpers';

describe('Authentication (integration)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('logs in with valid credentials and sets an httpOnly cookie', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send(USERS.kaya)
      .expect(200);

    expect(response.body.user).toMatchObject({ email: USERS.kaya.email, role: 'WORKSHOP' });
    expect(response.body.user.passwordHash).toBeUndefined();
    const cookie = String(response.headers['set-cookie']);
    expect(cookie).toContain('ajil_token=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
  });

  it('rejects a wrong password with 401 and the standard error format', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: USERS.kaya.email, password: 'wrong-password' })
      .expect(401);

    expect(response.body).toEqual({
      error: { code: 'UNAUTHORIZED', message: 'Invalid email or password.' },
    });
  });

  it('returns the current user from /auth/me when logged in', async () => {
    const cookie = await loginAs(app, USERS.admin);
    const response = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', cookie)
      .expect(200);

    expect(response.body.user).toMatchObject({ email: USERS.admin.email, role: 'SUPPLIER_ADMIN' });
  });

  it('returns 401 from /auth/me without a cookie', async () => {
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
  });

  it('clears the cookie on logout', async () => {
    const response = await request(app.getHttpServer()).post('/api/auth/logout').expect(204);
    expect(String(response.headers['set-cookie'])).toMatch(/ajil_token=;/);
  });
});
