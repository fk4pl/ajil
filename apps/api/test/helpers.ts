import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

/** Demo users created by prisma/seed.ts. */
export const USERS = {
  admin: { email: 'admin@ajil.local', password: 'Admin123!' },
  staff: { email: 'staff@ajil.local', password: 'Staff123!' },
  yildiz: { email: 'yildiz@ajil.local', password: 'Workshop123!' },
  demir: { email: 'demir@ajil.local', password: 'Workshop123!' },
  kaya: { email: 'kaya@ajil.local', password: 'Workshop123!' },
};

/** Starts the whole application in memory, configured like the real server. */
export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  app.use(cookieParser());
  configureApp(app);
  await app.init();
  return app;
}

/** Logs in and returns the Set-Cookie header to send with later requests. */
export async function loginAs(
  app: INestApplication,
  user: { email: string; password: string },
): Promise<string[]> {
  const response = await request(app.getHttpServer())
    .post('/api/auth/login')
    .send(user)
    .expect(200);
  const cookies = response.headers['set-cookie'];
  return Array.isArray(cookies) ? cookies : [cookies];
}
