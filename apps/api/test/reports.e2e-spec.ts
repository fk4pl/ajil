import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, loginAs, USERS } from './helpers';

/**
 * Dashboard figures against the real test database. Other test files change
 * the data too, so the tests compare the dashboard with the other screens
 * (invoices, orders, statement) instead of fixed numbers.
 */
describe('Dashboard and credit accounts (integration)', () => {
  let app: INestApplication;
  let staff: string[];
  let workshop: string[];
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    staff = await loginAs(app, USERS.staff);
    workshop = await loginAs(app, USERS.kaya);
  });

  afterAll(async () => {
    await app.close();
  });

  it('shows the same overdue amount as the open amounts of the overdue invoices', async () => {
    const dashboard = (await api().get('/api/reports/dashboard').set('Cookie', staff).expect(200))
      .body;
    const overdue = (
      await api().get('/api/invoices?status=OVERDUE').set('Cookie', staff).expect(200)
    ).body as { openAmount: number }[];

    expect(overdue.length).toBeGreaterThan(0); // the seed has an overdue invoice (Demir)
    expect(dashboard.overdueInvoiceCount).toBe(overdue.length);
    expect(dashboard.overdueAmount).toBe(overdue.reduce((sum, i) => sum + i.openAmount, 0));
  });

  it('counts the orders waiting for approval', async () => {
    const dashboard = (await api().get('/api/reports/dashboard').set('Cookie', staff)).body;
    const pending = (await api().get('/api/orders?status=PENDING_APPROVAL').set('Cookie', staff))
      .body as unknown[];
    expect(dashboard.pendingApprovals).toBe(pending.length);
  });

  it('derives each balance from the ledger and exposure like the credit check', async () => {
    const accounts = (
      await api().get('/api/reports/credit-accounts').set('Cookie', staff).expect(200)
    ).body as {
      workshopId: string;
      workshopName: string;
      creditLimit: number;
      ledgerBalance: number;
      approvedNotDelivered: number;
      exposure: number;
      available: number;
      nearLimit: boolean;
    }[];
    for (const a of accounts) {
      expect(a.exposure).toBe(a.ledgerBalance + a.approvedNotDelivered);
      expect(a.available).toBe(a.creditLimit - a.exposure);
      expect(a.nearLimit).toBe(a.exposure > 0 && a.exposure * 100 >= a.creditLimit * 80);
    }
    const yildiz = accounts.find((a) => a.workshopName === 'Yildiz Oto Servis')!;
    const statement = (
      await api().get(`/api/ledger/statement?workshopId=${yildiz.workshopId}`).set('Cookie', staff)
    ).body;
    expect(yildiz.ledgerBalance).toBe(statement.closingBalance);
  });

  it('lists the seeded workshop close to its limit among the workshops near their limit', async () => {
    const dashboard = (await api().get('/api/reports/dashboard').set('Cookie', staff)).body;
    expect(dashboard.nearLimitPercent).toBe(80);
    expect(
      dashboard.workshopsNearLimit.map((w: { workshopName: string }) => w.workshopName),
    ).toContain('Yildiz Oto Servis');
  });

  it('returns 403 to a workshop user and 401 without logging in', async () => {
    await api().get('/api/reports/dashboard').set('Cookie', workshop).expect(403);
    await api().get('/api/reports/credit-accounts').set('Cookie', workshop).expect(403);
    await api().get('/api/reports/dashboard').expect(401);
  });
});
