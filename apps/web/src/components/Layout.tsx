import { NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { NAV_ITEMS } from '../navigation';
import { badgeText } from '../pages/notifications/unread';
import { useUnreadNotificationCount } from '../pages/notifications/useUnreadNotificationCount';

/**
 * Page frame: sidebar with the screens of the user's role, header, content.
 * The sidebar and header are hidden when printing (`print:hidden`).
 */
export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  // Hooks must run on every render, so the count is read before the early return.
  const unreadCount = useUnreadNotificationCount(user?.role === 'WORKSHOP');
  if (!user) return null;

  const items = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div className="flex min-h-screen">
      <aside className="w-60 shrink-0 bg-slate-900 text-slate-100 print:hidden">
        <div className="px-5 py-4 text-xl font-bold tracking-tight">Ajil</div>
        <nav className="flex flex-col gap-1 px-2">
          {items.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center justify-between rounded px-3 py-2 text-sm ${isActive ? 'bg-slate-700 font-medium' : 'hover:bg-slate-800'}`
              }
            >
              {item.label}
              {item.badge === 'unreadNotifications' && <CountBadge count={unreadCount} />}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-end gap-4 border-b border-slate-200 bg-white px-6 py-3 print:hidden">
          <span className="text-sm text-slate-600">
            {user.name} <span className="text-slate-400">({user.role})</span>
          </span>
          <button
            onClick={handleLogout}
            className="rounded border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100"
          >
            Log out
          </button>
        </header>
        <main className="flex-1 p-6 print:p-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

/** Small red pill with a count; renders nothing for zero. */
function CountBadge({ count }: { count: number }) {
  const text = badgeText(count);
  if (!text) return null;
  return (
    <span
      aria-label={`${count} unread notifications`}
      className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white"
    >
      {text}
    </span>
  );
}
