import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser } from './auth-user';

/** Supplier users may see every workshop; a workshop user only their own. */
export function canAccessWorkshop(user: AuthUser, workshopId: string): boolean {
  if (user.role === Role.SUPPLIER_ADMIN || user.role === Role.SUPPLIER_STAFF) return true;
  return user.workshopId !== null && user.workshopId === workshopId;
}

/**
 * Call this in a service after loading a record that belongs to a workshop
 * (an order, an invoice, ...). Throws 403 if the user may not see it.
 */
export function assertCanAccessWorkshop(user: AuthUser, workshopId: string): void {
  if (!canAccessWorkshop(user, workshopId)) {
    throw new ForbiddenException("You do not have access to this workshop's data.");
  }
}
