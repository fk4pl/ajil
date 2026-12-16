// Pattern: Repository, see docs/DESIGN.md
import type { Product } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const PRODUCT_REPOSITORY = Symbol('PRODUCT_REPOSITORY');

export interface ProductSearch {
  text?: string; // matches name, SKU, brand or compatibility
  brand?: string;
  onlyActive?: boolean;
}

export interface NewProduct {
  sku: string;
  name: string;
  brand: string;
  compatibility: string;
  unitPrice: number; // kuruş
  active: boolean;
  createdById: string;
}

export type ProductChanges = Partial<Omit<NewProduct, 'createdById'>>;

export interface ProductRepository {
  search(filter: ProductSearch): Promise<Product[]>;
  findById(id: string, tx?: TransactionClient): Promise<Product | null>;
  findByIds(ids: string[], tx?: TransactionClient): Promise<Product[]>;
  findBySku(sku: string): Promise<Product | null>;
  create(data: NewProduct): Promise<Product>;
  update(id: string, changes: ProductChanges): Promise<Product>;
}
