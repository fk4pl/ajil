import { Inject, Injectable } from '@nestjs/common';
import { Role, type Product } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import {
  AUDIT_LOG_REPOSITORY,
  type AuditLogRepository,
} from '../shared/audit/audit-log.repository';
import { DomainError } from '../shared/domain/domain-error';
import { CreateProductDto, ProductQueryDto, UpdateProductDto } from './dto/product.dto';
import { PRODUCT_REPOSITORY, type ProductRepository } from './repositories/product.repository';

/** Use cases of the catalogue: browsing for workshops, product management for the supplier. */
@Injectable()
export class CatalogService {
  constructor(
    @Inject(PRODUCT_REPOSITORY) private readonly products: ProductRepository,
    @Inject(AUDIT_LOG_REPOSITORY) private readonly audit: AuditLogRepository,
  ) {}

  /** Workshops only see products that are still sold; the supplier sees all of them. */
  search(user: AuthUser, query: ProductQueryDto): Promise<Product[]> {
    return this.products.search({
      text: query.text || undefined,
      brand: query.brand || undefined,
      onlyActive: user.role === Role.WORKSHOP,
    });
  }

  async get(user: AuthUser, id: string): Promise<Product> {
    const product = await this.products.findById(id);
    if (!product || (user.role === Role.WORKSHOP && !product.active)) {
      throw productNotFound();
    }
    return product;
  }

  async create(user: AuthUser, dto: CreateProductDto): Promise<Product> {
    if (await this.products.findBySku(dto.sku)) {
      throw new DomainError('SKU_TAKEN', `A product with SKU ${dto.sku} already exists.`, 409);
    }
    const product = await this.products.create({
      ...dto,
      active: dto.active ?? true,
      createdById: user.id,
    });
    await this.audit.record({
      actorId: user.id,
      action: 'PRODUCT_CREATED',
      entityType: 'Product',
      entityId: product.id,
      data: { sku: product.sku, unitPrice: product.unitPrice },
    });
    return product;
  }

  /** Price changes affect only new orders: order lines keep the price at order time. */
  async update(user: AuthUser, id: string, dto: UpdateProductDto): Promise<Product> {
    const before = await this.products.findById(id);
    if (!before) throw productNotFound();
    const previous = { unitPrice: before.unitPrice, active: before.active };
    const product = await this.products.update(id, dto);
    await this.audit.record({
      actorId: user.id,
      action: 'PRODUCT_UPDATED',
      entityType: 'Product',
      entityId: id,
      data: { changes: { ...dto }, previous },
    });
    return product;
  }
}

function productNotFound(): DomainError {
  return new DomainError('PRODUCT_NOT_FOUND', 'Product not found.', 404);
}
