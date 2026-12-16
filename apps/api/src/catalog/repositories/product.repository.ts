// Pattern: Repository, see docs/DESIGN.md
// Owner: Phase 1 (catalogue). Extend this interface as the module needs.
import type { Product } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const PRODUCT_REPOSITORY = Symbol('PRODUCT_REPOSITORY');

export interface ProductSearch {
  text?: string; // matches name, SKU, brand or compatibility
  brand?: string;
  onlyActive?: boolean;
}

export interface ProductRepository {
  search(filter: ProductSearch): Promise<Product[]>;
  findById(id: string, tx?: TransactionClient): Promise<Product | null>;
  findByIds(ids: string[], tx?: TransactionClient): Promise<Product[]>;
}
