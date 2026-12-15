export type Role = 'SUPPLIER_ADMIN' | 'SUPPLIER_STAFF' | 'WORKSHOP';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  workshopId: string | null;
}

export const SUPPLIER_ROLES: Role[] = ['SUPPLIER_ADMIN', 'SUPPLIER_STAFF'];

export function isSupplier(user: AuthUser): boolean {
  return SUPPLIER_ROLES.includes(user.role);
}
