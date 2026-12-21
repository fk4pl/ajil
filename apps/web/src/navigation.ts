import type { Role } from './auth/types.ts';

export interface NavItem {
  path: string;
  label: string;
  roles: Role[];
  /** A count shown next to the label; the only one so far is unread notifications. */
  badge?: 'unreadNotifications';
}

const WORKSHOP: Role[] = ['WORKSHOP'];
const SUPPLIER: Role[] = ['SUPPLIER_ADMIN', 'SUPPLIER_STAFF'];

/** Sidebar entries. Each role only sees its own screens. */
export const NAV_ITEMS: NavItem[] = [
  // Workshop screens
  { path: '/catalog', label: 'Catalogue', roles: WORKSHOP },
  { path: '/cart', label: 'Cart', roles: WORKSHOP },
  { path: '/orders', label: 'My orders', roles: WORKSHOP },
  { path: '/invoices', label: 'My invoices', roles: WORKSHOP },
  { path: '/statement', label: 'Account statement', roles: WORKSHOP },
  { path: '/returns', label: 'Returns', roles: WORKSHOP },
  {
    path: '/notifications',
    label: 'Notifications',
    roles: WORKSHOP,
    badge: 'unreadNotifications',
  },
  // Supplier screens
  { path: '/supplier/dashboard', label: 'Dashboard', roles: SUPPLIER },
  { path: '/supplier/orders', label: 'Pending orders', roles: SUPPLIER },
  { path: '/supplier/workshops', label: 'Workshops & credit', roles: SUPPLIER },
  { path: '/supplier/deliveries', label: 'Deliveries', roles: SUPPLIER },
  { path: '/supplier/payments', label: 'Payments', roles: SUPPLIER },
  { path: '/supplier/returns', label: 'Returns', roles: SUPPLIER },
  { path: '/supplier/credit-policy', label: 'Credit policy', roles: SUPPLIER },
  { path: '/supplier/products', label: 'Products', roles: SUPPLIER },
  { path: '/supplier/users', label: 'Users', roles: ['SUPPLIER_ADMIN'] },
];

export function homePathFor(role: Role): string {
  return role === 'WORKSHOP' ? '/catalog' : '/supplier/dashboard';
}
