// Pattern: Repository, see docs/DESIGN.md
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const DELIVERY_REPOSITORY = Symbol('DELIVERY_REPOSITORY');

export interface NewDelivery {
  orderId: string;
  deliveredAt: Date;
  deliveredById: string;
  note: string | null;
}

export interface DeliveryRepository {
  /** Saves the delivery record. An order can be delivered only once (unique orderId). */
  create(delivery: NewDelivery, tx?: TransactionClient): Promise<{ id: string }>;
}
