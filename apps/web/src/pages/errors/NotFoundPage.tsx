import { Link, useLocation } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { homePathFor } from '../../navigation';

/**
 * Shown inside the normal layout for an address that matches no screen, so the
 * user sees what went wrong instead of being moved somewhere without a reason.
 */
export function NotFoundPage() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  // The layout only renders for a logged-in user; "/" is the fallback just in case.
  const home = user ? homePathFor(user.role) : '/';

  return (
    <section className="max-w-xl">
      <p className="text-sm font-semibold text-slate-500">404</p>
      <h1 className="mb-2 text-2xl font-semibold">Page not found</h1>
      <p className="mb-4 text-slate-600">
        There is no page at <code className="rounded bg-slate-100 px-1">{pathname}</code>.
      </p>
      <Link
        to={home}
        className="inline-block rounded bg-slate-900 px-3 py-1.5 text-sm text-white hover:bg-slate-700"
      >
        Go to home page
      </Link>
    </section>
  );
}
