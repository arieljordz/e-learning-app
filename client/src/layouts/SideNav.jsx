import { useDispatch, useSelector } from 'react-redux';
import { LogOut } from 'lucide-react';
import { NavLink } from 'react-router';
import ThemeToggle from '../features/appearance/ThemeToggle.jsx';
import { selectCurrentUser, signOut } from '../features/auth/authSlice.js';
import { ROLE_LABELS } from '../features/auth/roles.js';
import InstallButton from '../features/install/InstallButton.jsx';
import { UnreadBadge, UnreadText } from '../features/notifications/UnreadBadge.jsx';
import Brand from './Brand.jsx';

/** Icon above a short label on tablets; icon beside the label on wide screens. */
const ITEM =
  'flex w-full flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[0.8125rem] leading-tight lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-base';

const linkClass = ({ isActive }) =>
  `${ITEM} ${
    isActive
      ? 'bg-brand-100 font-bold text-brand-700'
      : 'font-medium text-ink-500 hover:bg-brand-50 hover:text-ink-900'
  }`;

/** Slim rail on tablets, full sidebar on laptops. Phones use PhoneNav instead. */
export default function SideNav({ nav, unreadAlerts }) {
  const user = useSelector(selectCurrentUser);
  const dispatch = useDispatch();

  return (
    <aside className="sticky top-0 hidden h-dvh w-24 shrink-0 flex-col overflow-y-auto border-r border-ink-200 bg-surface px-2 py-4 md:flex print:!hidden lg:w-60 lg:px-3">
      <div className="mb-4 hidden px-3 lg:block">
        <Brand />
      </div>
      <nav aria-label={`${nav.title} navigation`} className="flex-1">
        <ul className="space-y-1">
          {nav.items.map(({ label, to, end = false, icon: Icon }) => (
            <li key={label}>
              <NavLink to={to} end={end} className={linkClass}>
                <span className="relative shrink-0">
                  <Icon aria-hidden="true" className="size-6" />
                  {label === 'Alerts' && <UnreadBadge count={unreadAlerts} />}
                </span>
                {label}
                {label === 'Alerts' && <UnreadText count={unreadAlerts} />}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      {user && (
        <div className="mt-4 border-t border-ink-200 pt-3">
          <div className="hidden px-3 pb-2 lg:block">
            <p className="truncate font-semibold text-ink-900">
              {user.firstName} {user.lastName}
            </p>
            <p className="truncate text-sm text-ink-500">{ROLE_LABELS[user.role]}</p>
          </div>
          <ThemeToggle withLabel className={linkClass({ isActive: false })} />
          <InstallButton className={linkClass({ isActive: false })} />
          <button
            type="button"
            onClick={() => dispatch(signOut())}
            className={linkClass({ isActive: false })}
          >
            <LogOut aria-hidden="true" className="size-6 shrink-0" />
            Sign out
          </button>
        </div>
      )}
    </aside>
  );
}
