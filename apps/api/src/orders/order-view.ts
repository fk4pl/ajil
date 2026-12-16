import type { OrderStatus } from '@prisma/client';
import type { CreditCheckSnapshot } from '../credit/domain/credit-check-result';
import { Order } from './domain/order';
import type { OrderDetails } from './repositories/order.repository';

/** What the API returns for an order. Amounts are integer kuruş. */
export interface OrderView {
  id: string;
  workshopId: string;
  workshopName: string;
  status: OrderStatus;
  totalAmount: number;
  createdAt: Date;
  decidedAt: Date | null;
  rejectionReason: string | null;
  cancelledAt: Date | null;
  policyVersion: number | null;
  creditCheckSnapshot: CreditCheckSnapshot | null;
  lines: {
    productId: string;
    sku: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }[];
}

export function toOrderView(record: OrderDetails): OrderView {
  return {
    id: record.id,
    workshopId: record.workshopId,
    workshopName: record.workshop.name,
    status: record.status,
    totalAmount: record.totalAmount,
    createdAt: record.createdAt,
    decidedAt: record.decidedAt,
    rejectionReason: record.rejectionReason,
    cancelledAt: record.cancelledAt,
    policyVersion: record.policyVersion,
    creditCheckSnapshot: snapshotOf(record),
    lines: record.lines.map((line) => ({
      productId: line.productId,
      sku: line.product.sku,
      name: line.product.name,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      lineTotal: line.lineTotal,
    })),
  };
}

/** Rebuilds the domain object (with its State) from a database row. */
export function toDomain(record: OrderDetails): Order {
  return Order.restore({ ...record, creditCheckSnapshot: snapshotOf(record) });
}

function snapshotOf(record: OrderDetails): CreditCheckSnapshot | null {
  return (record.creditCheckSnapshot as CreditCheckSnapshot | null) ?? null;
}
