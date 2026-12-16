// Pattern: Repository, see docs/DESIGN.md
// Owner: Phase 1 (orders). Extend this interface as the module needs.
import type { Order, OrderLine, OrderStatus } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const ORDER_REPOSITORY = Symbol('ORDER_REPOSITORY');

export type OrderWithLines = Order & { lines: OrderLine[] };

export interface OrderRepository {
  findById(id: string, tx?: TransactionClient): Promise<OrderWithLines | null>;
  findByWorkshop(workshopId: string): Promise<OrderWithLines[]>;
  findByStatus(status: OrderStatus): Promise<OrderWithLines[]>;
  /** Total of approved orders that are not yet delivered (part of credit exposure). */
  sumApprovedNotDelivered(workshopId: string, tx?: TransactionClient): Promise<number>;
}
