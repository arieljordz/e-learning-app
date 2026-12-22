import { Suspense, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import Spinner from '../components/ui/Spinner.jsx';
import { selectCurrentUser, signOut } from '../features/auth/authSlice.js';
import { ROLE_LABELS } from '../features/auth/roles.js';
import { NAVIGATION } from './navigation.js';

const linkClass = ({ isActive }) =>
  `flex items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
    isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-700 hover:bg-ink-50'
  }`;

function NavItems({ items }) {
  return (
    <ul className="space-y-1">
      {items.map((item) => (
        <li key={item.label}>
          {item.to ? (
            <NavLink to={item.to} end={item.end ?? false} className={linkClass}>
              {item.label}
            </NavLink>
          ) : (
            <span
              aria-disabled="true"
              className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-ink-500"
            >
              {item.label}
              <span className="text-xs">Soon</span>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Signed-in user, profile link, and sign out. */
function AccountPanel({ role }) {
  const user = useSelector(selectCurrentUser);
  const dispatch = useDispatch();
  if (!user) return null;

  return (
    <div className="border-t border-ink-200 pt-4">
      <p className="truncate px-3 text-sm font-medium text-ink-900">
        {user.firstName} {user.lastName}
      </p>
      <p className="truncate px-3 text-xs text-ink-500">
        {user.email} · {ROLE_LABELS[user.role]}
      </p>
      <ul className="mt-3 space-y-1">
        <li>
          <NavLink to={`/${role}/profile`} end className={linkClass}>
            Profile
          </NavLink>
        </li>
        <li>
          <button
            type="button"
            onClick={() => dispatch(signOut())}
            className="flex w-full items-center rounded-lg px-3 py-2 text-left text-sm font-medium text-ink-700 hover:bg-ink-50"
          >
            Sign out
          </button>
        </li>
      </ul>
    </div>
  );
}

function Brand() {
  return (
    <Link to="/" className="text-lg font-bold tracking-tight text-ink-900">
      Learn<span className="text-brand-600">Hub</span>
    </Link>
  );
}

/**
 * Shell for authenticated areas: fixed sidebar on desktop, slide-over drawer on
 * mobile/tablet. One layout serves all roles; navigation differs by role.
 */
export default function DashboardLayout({ role }) {
  const nav = NAVIGATION[role];
  const { pathname } = useLocation();
  // The drawer is open only on the path where it was opened, so navigating closes it.
  const [openedOnPath, setOpenedOnPath] = useState(null);
  const menuOpen = openedOnPath === pathname;
  const setMenuOpen = (open) => setOpenedOnPath(open ? pathname : null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (event) => event.key === 'Escape' && setOpenedOnPath(null);
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  return (
    <div className="min-h-dvh lg:flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 overflow-y-auto border-r border-ink-200 bg-white lg:flex lg:flex-col">
        <div className="flex h-16 items-center px-6">
          <Brand />
        </div>
        <nav aria-label={`${nav.title} navigation`} className="flex-1 px-3 py-4">
          <NavItems items={nav.items} />
        </nav>
        <div className="px-3 pb-4">
          <AccountPanel role={role} />
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-ink-200 bg-white px-4 lg:hidden">
        <Brand />
        <button
          type="button"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav"
          className="rounded-lg p-2 text-ink-700 hover:bg-ink-50"
        >
          <span className="sr-only">{menuOpen ? 'Close menu' : 'Open menu'}</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </header>

      {/* Mobile drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-ink-900/40"
            onClick={() => setMenuOpen(false)}
          />
          <div
            id="mobile-nav"
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col bg-white p-4 shadow-xl"
          >
            <div className="mb-4 px-3">
              <Brand />
            </div>
            <nav aria-label={`${nav.title} navigation`} className="flex-1">
              <NavItems items={nav.items} />
            </nav>
            <AccountPanel role={role} />
          </div>
        </div>
      )}

      <main id="main-content" className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
        {/* Pages may be separate chunks; keep the shell in place while one loads. */}
        <Suspense fallback={<Spinner label="Loading page" />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
