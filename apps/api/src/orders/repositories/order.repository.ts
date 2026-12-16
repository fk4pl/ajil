// Pattern: Repository, see docs/DESIGN.md
import type { Order as OrderRecord, OrderLine, OrderStatus } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import type { Order } from '../domain/order';

export const ORDER_REPOSITORY = Symbol('ORDER_REPOSITORY');

/** An order row with its lines and the names needed for display. */
export type OrderDetails = OrderRecord & {
  lines: (OrderLine & { product: { sku: string; name: string } })[];
  workshop: { name: string };
};

export interface OrderFilter {
  workshopId?: string;
  status?: OrderStatus;
}

export interface OrderRepository {
  findById(id: string, tx?: TransactionClient): Promise<OrderDetails | null>;
  findMany(filter: OrderFilter): Promise<OrderDetails[]>;
  /** Total of approved orders that are not yet delivered (part of credit exposure). */
  sumApprovedNotDelivered(workshopId: string, tx?: TransactionClient): Promise<number>;
  create(order: Order, tx?: TransactionClient): Promise<void>;
  /**
   * Stores the order's new status and decision. Saves only if the row still has
   * `previousStatus`; otherwise someone else changed it first and a
   * CONCURRENT_UPDATE error (409) is thrown.
   */
  save(order: Order, previousStatus: OrderStatus, tx?: TransactionClient): Promise<void>;
}
