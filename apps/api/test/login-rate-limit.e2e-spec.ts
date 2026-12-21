import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers';

describe('Login rate limiting (integration)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp(); // fresh app = fresh rate-limit counters
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 429 with a plain message after 5 login attempts within a minute', async () => {
    const attempt = () =>
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'attacker@example.com', password: 'guess' });

    for (let i = 0; i < 5; i++) {
      await attempt().expect(401);
    }
    const blocked = await attempt().expect(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect(blocked.body.error.message).toBe(
      'Too many attempts. Please wait a minute and try again.',
    );
  });
});
