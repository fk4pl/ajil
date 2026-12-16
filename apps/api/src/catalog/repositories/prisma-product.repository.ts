import { Injectable } from '@nestjs/common';
import type { Prisma, Product } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import { NewProduct, ProductChanges, ProductRepository, ProductSearch } from './product.repository';

@Injectable()
export class PrismaProductRepository implements ProductRepository {
  constructor(private readonly prisma: PrismaService) {}

  search(filter: ProductSearch): Promise<Product[]> {
    const where: Prisma.ProductWhereInput = {};
    if (filter.onlyActive) where.active = true;
    if (filter.brand) where.brand = { equals: filter.brand, mode: 'insensitive' };
    if (filter.text) {
      const contains = { contains: filter.text, mode: 'insensitive' as const };
      where.OR = [
        { name: contains },
        { sku: contains },
        { brand: contains },
        { compatibility: contains },
      ];
    }
    return this.prisma.product.findMany({ where, orderBy: [{ brand: 'asc' }, { name: 'asc' }] });
  }

  findById(id: string, tx?: TransactionClient): Promise<Product | null> {
    return (tx ?? this.prisma).product.findUnique({ where: { id } });
  }

  findByIds(ids: string[], tx?: TransactionClient): Promise<Product[]> {
    return (tx ?? this.prisma).product.findMany({ where: { id: { in: ids } } });
  }

  findBySku(sku: string): Promise<Product | null> {
    return this.prisma.product.findUnique({ where: { sku } });
  }

  create(data: NewProduct): Promise<Product> {
    return this.prisma.product.create({ data });
  }

  update(id: string, changes: ProductChanges): Promise<Product> {
    return this.prisma.product.update({ where: { id }, data: changes });
  }
}
