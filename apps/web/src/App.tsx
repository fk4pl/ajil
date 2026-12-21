import { Navigate, Outlet, Route, Routes } from 'react-router';
import { useAuth } from './auth/AuthContext';
import { Role } from './auth/types';
import { Layout } from './components/Layout';
import { RequireRole } from './components/RequireRole';
import { homePathFor } from './navigation';
import { LoginPage } from './pages/auth/LoginPage';
import { CatalogPage } from './pages/catalog/CatalogPage';
import { ProductsPage } from './pages/catalog/ProductsPage';
import { CreditPolicyPage } from './pages/credit/CreditPolicyPage';
import { WorkshopsPage } from './pages/credit/WorkshopsPage';
import { NotFoundPage } from './pages/errors/NotFoundPage';
import { DeliveriesPage } from './pages/invoicing/DeliveriesPage';
import { InvoiceDetailPage } from './pages/invoicing/InvoiceDetailPage';
import { MyInvoicesPage } from './pages/invoicing/MyInvoicesPage';
import { StatementPage, SupplierStatementPage } from './pages/ledger/StatementPage';
import { NotificationsPage } from './pages/notifications/NotificationsPage';
import { CartPage } from './pages/orders/CartPage';
import { MyOrdersPage } from './pages/orders/MyOrdersPage';
import { PendingOrdersPage } from './pages/orders/PendingOrdersPage';
import { PaymentsPage } from './pages/payments/PaymentsPage';
import { DashboardPage } from './pages/reports/DashboardPage';
import { MyReturnsPage } from './pages/returns/MyReturnsPage';
import { ReturnsManagementPage } from './pages/returns/ReturnsManagementPage';
import { UsersPage } from './pages/users/UsersPage';

const WORKSHOP: Role[] = ['WORKSHOP'];
const SUPPLIER: Role[] = ['SUPPLIER_ADMIN', 'SUPPLIER_STAFF'];
const ADMIN: Role[] = ['SUPPLIER_ADMIN'];

function HomeRedirect() {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  return <Navigate to={user ? homePathFor(user.role) : '/login'} replace />;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<HomeRedirect />} />

      <Route
        element={
          <RequireRole>
            <Layout />
          </RequireRole>
        }
      >
        {/* Workshop screens */}
        <Route element={<RoleOutlet roles={WORKSHOP} />}>
          <Route path="/catalog" element={<CatalogPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/orders" element={<MyOrdersPage />} />
          <Route path="/invoices" element={<MyInvoicesPage />} />
          <Route
            path="/invoices/:invoiceId"
            element={<InvoiceDetailPage backTo="/invoices" backLabel="My invoices" />}
          />
          <Route path="/statement" element={<StatementPage />} />
          <Route path="/returns" element={<MyReturnsPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
        </Route>

        {/* Supplier screens */}
        <Route path="/supplier" element={<RoleOutlet roles={SUPPLIER} />}>
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="orders" element={<PendingOrdersPage />} />
          <Route path="workshops" element={<WorkshopsPage />} />
          <Route path="workshops/:workshopId/statement" element={<SupplierStatementPage />} />
          <Route path="deliveries" element={<DeliveriesPage />} />
          <Route
            path="invoices/:invoiceId"
            element={<InvoiceDetailPage backTo="/supplier/deliveries" backLabel="Deliveries" />}
          />
          <Route path="payments" element={<PaymentsPage />} />
          <Route path="returns" element={<ReturnsManagementPage />} />
          <Route path="credit-policy" element={<CreditPolicyPage />} />
          <Route path="products" element={<ProductsPage />} />
          <Route element={<RoleOutlet roles={ADMIN} />}>
            <Route path="users" element={<UsersPage />} />
          </Route>
        </Route>

        {/* Any other address: a 404 page inside the layout (logged-out users go to login first) */}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

/** Renders the child routes only for the given roles. */
function RoleOutlet({ roles }: { roles: Role[] }) {
  return (
    <RequireRole roles={roles}>
      <Outlet />
    </RequireRole>
  );
}
