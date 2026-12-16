import { Role, type Product } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import type { AuditLogRepository, AuditRecord } from '../shared/audit/audit-log.repository';
import { DomainError } from '../shared/domain/domain-error';
import { CatalogService } from './catalog.service';
import type {
  NewProduct,
  ProductChanges,
  ProductRepository,
  ProductSearch,
} from './repositories/product.repository';

/** In-memory fake: no database needed. */
class FakeProductRepository implements ProductRepository {
  lastSearch: ProductSearch | null = null;
  constructor(public products: Product[]) {}
  async search(filter: ProductSearch) {
    this.lastSearch = filter;
    return this.products.filter((p) => !filter.onlyActive || p.active);
  }
  async findById(id: string) {
    return this.products.find((p) => p.id === id) ?? null;
  }
  async findByIds(ids: string[]) {
    return this.products.filter((p) => ids.includes(p.id));
  }
  async findBySku(sku: string) {
    return this.products.find((p) => p.sku === sku) ?? null;
  }
  async create(data: NewProduct) {
    const product = {
      ...data,
      id: `p${this.products.length + 1}`,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.products.push(product);
    return product;
  }
  async update(id: string, changes: ProductChanges) {
    const product = (await this.findById(id))!;
    Object.assign(product, changes);
    return product;
  }
}

class FakeAuditLog implements AuditLogRepository {
  records: AuditRecord[] = [];
  async record(entry: AuditRecord) {
    this.records.push(entry);
  }
}

const product = (id: string, active = true): Product => ({
  id,
  sku: `SKU-${id}`,
  name: `Part ${id}`,
  brand: 'Bosch',
  compatibility: 'Renault Clio',
  unitPrice: 10_000,
  active,
  createdById: null,
  createdAt: new Date(),
  updatedAt: new Date(),
});

const workshopUser: AuthUser = {
  id: 'u1',
  email: 'w@x',
  name: 'W',
  role: Role.WORKSHOP,
  workshopId: 'w1',
};
const staffUser: AuthUser = {
  id: 's1',
  email: 's@x',
  name: 'S',
  role: Role.SUPPLIER_STAFF,
  workshopId: null,
};

describe('CatalogService', () => {
  let repo: FakeProductRepository;
  let audit: FakeAuditLog;
  let service: CatalogService;

  beforeEach(() => {
    repo = new FakeProductRepository([product('1'), product('2', false)]);
    audit = new FakeAuditLog();
    service = new CatalogService(repo, audit);
  });

  it('shows workshops only active products', async () => {
    const result = await service.search(workshopUser, { text: 'pad' });
    expect(result.map((p) => p.id)).toEqual(['1']);
    expect(repo.lastSearch).toEqual({ text: 'pad', brand: undefined, onlyActive: true });
  });

  it('shows the supplier inactive products too', async () => {
    expect(await service.search(staffUser, {})).toHaveLength(2);
  });

  it('hides an inactive product from a workshop (404)', async () => {
    await expect(service.get(workshopUser, '2')).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.get(staffUser, '2')).resolves.toMatchObject({ id: '2' });
  });

  it('creates a product and records who created it in the audit log', async () => {
    const created = await service.create(staffUser, {
      sku: 'NEW-1',
      name: 'Spark plug',
      brand: 'NGK',
      compatibility: 'Fiat Egea',
      unitPrice: 4_500,
    });
    expect(created).toMatchObject({ sku: 'NEW-1', active: true, createdById: 's1' });
    expect(audit.records[0]).toMatchObject({ actorId: 's1', action: 'PRODUCT_CREATED' });
  });

  it('refuses a duplicate SKU with 409', async () => {
    const dto = { sku: 'SKU-1', name: 'x', brand: 'x', compatibility: 'x', unitPrice: 1 };
    await expect(service.create(staffUser, dto)).rejects.toThrow(DomainError);
    await expect(service.create(staffUser, dto)).rejects.toMatchObject({
      code: 'SKU_TAKEN',
      statusCode: 409,
    });
  });

  it('deactivates a product and audits the previous values', async () => {
    const updated = await service.update(staffUser, '1', { active: false });
    expect(updated.active).toBe(false);
    expect(audit.records[0]).toMatchObject({
      action: 'PRODUCT_UPDATED',
      data: { previous: { active: true, unitPrice: 10_000 } },
    });
  });

  it('returns 404 when updating a missing product', async () => {
    await expect(service.update(staffUser, 'missing', { unitPrice: 5 })).rejects.toMatchObject({
      code: 'PRODUCT_NOT_FOUND',
    });
  });
});
