import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, loginAs, USERS } from './helpers';

describe('Catalogue (integration)', () => {
  let app: INestApplication;
  let workshopCookie: string[];
  let staffCookie: string[];
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    workshopCookie = await loginAs(app, USERS.kaya);
    staffCookie = await loginAs(app, USERS.staff);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('browsing', () => {
    it('returns 401 without a login', async () => {
      await api().get('/api/catalog/products').expect(401);
    });

    it('searches by text across name, SKU, brand and compatibility', async () => {
      const response = await api()
        .get('/api/catalog/products?text=clio')
        .set('Cookie', workshopCookie)
        .expect(200);
      expect(response.body.length).toBeGreaterThan(0);
      for (const product of response.body) {
        const haystack = `${product.name} ${product.sku} ${product.brand} ${product.compatibility}`;
        expect(haystack.toLowerCase()).toContain('clio');
      }
    });

    it('filters by brand', async () => {
      const response = await api()
        .get('/api/catalog/products?brand=bosch')
        .set('Cookie', workshopCookie)
        .expect(200);
      expect(response.body.length).toBeGreaterThan(0);
      expect(response.body.every((p: { brand: string }) => p.brand === 'Bosch')).toBe(true);
    });

    it('hides discontinued products from workshops but shows them to the supplier', async () => {
      const forWorkshop = await api()
        .get('/api/catalog/products?text=IGN-COI-001')
        .set('Cookie', workshopCookie)
        .expect(200);
      expect(forWorkshop.body).toHaveLength(0);

      const forSupplier = await api()
        .get('/api/catalog/products?text=IGN-COI-001')
        .set('Cookie', staffCookie)
        .expect(200);
      expect(forSupplier.body).toHaveLength(1);
      expect(forSupplier.body[0].active).toBe(false);
    });

    it('returns 400 for a malformed product id', async () => {
      await api().get('/api/catalog/products/not-a-uuid').set('Cookie', workshopCookie).expect(400);
    });
  });

  describe('product management', () => {
    const newProduct = () => ({
      sku: `TEST-${Date.now()}`,
      name: 'Test wiper blade',
      brand: 'Valeo',
      compatibility: 'Toyota Corolla 2019+',
      unitPrice: 34_990,
    });

    it('lets supplier staff create a product with a price in kuruş', async () => {
      const response = await api()
        .post('/api/catalog/products')
        .set('Cookie', staffCookie)
        .send(newProduct())
        .expect(201);
      expect(response.body).toMatchObject({ unitPrice: 34_990, active: true });
    });

    it('returns 403 when a workshop tries to create a product', async () => {
      await api()
        .post('/api/catalog/products')
        .set('Cookie', workshopCookie)
        .send(newProduct())
        .expect(403);
    });

    it.each([
      ['a negative price', { unitPrice: -100 }],
      ['a fractional price', { unitPrice: 10.5 }],
      ['a missing name', { name: undefined }],
      ['an unknown field', { discount: 10 }],
    ])('returns 400 for %s', async (_label, change) => {
      const response = await api()
        .post('/api/catalog/products')
        .set('Cookie', staffCookie)
        .send({ ...newProduct(), ...change })
        .expect(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('returns 409 for a duplicate SKU', async () => {
      const product = newProduct();
      await api()
        .post('/api/catalog/products')
        .set('Cookie', staffCookie)
        .send(product)
        .expect(201);
      const response = await api()
        .post('/api/catalog/products')
        .set('Cookie', staffCookie)
        .send(product)
        .expect(409);
      expect(response.body.error.code).toBe('SKU_TAKEN');
    });

    it('changes the price and deactivates a product', async () => {
      const created = await api()
        .post('/api/catalog/products')
        .set('Cookie', staffCookie)
        .send(newProduct())
        .expect(201);
      const response = await api()
        .patch(`/api/catalog/products/${created.body.id}`)
        .set('Cookie', staffCookie)
        .send({ unitPrice: 39_990, active: false })
        .expect(200);
      expect(response.body).toMatchObject({ unitPrice: 39_990, active: false });

      await api()
        .get(`/api/catalog/products/${created.body.id}`)
        .set('Cookie', workshopCookie)
        .expect(404);
    });
  });
});
