import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Ellipsis, LogOut } from 'lucide-react';
import { NavLink, useLocation } from 'react-router';
import Dialog from '../components/ui/Dialog.jsx';
import ThemeToggle from '../features/appearance/ThemeToggle.jsx';
import { signOut } from '../features/auth/authSlice.js';
import InstallButton from '../features/install/InstallButton.jsx';
import { UnreadBadge, UnreadText } from '../features/notifications/UnreadBadge.jsx';

const ITEM =
  'flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[0.8125rem] leading-tight';
const tone = (active) => (active ? 'font-bold text-brand-700' : 'font-medium text-ink-500');
const SHEET_ITEM =
  'flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left font-medium text-ink-900 hover:bg-brand-50';

function BarContent({ icon: Icon, label, active, unread }) {
  return (
    <>
      <span className={`rounded-full px-4 py-0.5 ${active ? 'bg-brand-100' : ''}`}>
        <span className="relative block">
          <Icon aria-hidden="true" className="size-6" />
          <UnreadBadge count={unread} />
        </span>
      </span>
      <span>
        {label}
        <UnreadText count={unread} />
      </span>
    </>
  );
}

/** Fixed bar at the bottom of phone screens, with "More" for what doesn't fit. */
export default function PhoneNav({ nav, unreadAlerts }) {
  const dispatch = useDispatch();
  const { pathname } = useLocation();
  // Open only on the path where it was opened, so navigating closes it.
  const [openedOnPath, setOpenedOnPath] = useState(null);
  const open = openedOnPath === pathname;
  const close = () => setOpenedOnPath(null);

  const barItems = nav.items.filter(({ label }) => nav.phoneBar.includes(label));
  const moreItems = nav.items.filter(({ label }) => !nav.phoneBar.includes(label));
  const unreadFor = (label) => (label === 'Alerts' ? unreadAlerts : 0);
  const unreadInMore = nav.phoneBar.includes('Alerts') ? 0 : unreadAlerts;
  const inMore = moreItems.some(({ to }) => pathname.startsWith(to));

  return (
    <nav
      aria-label={`${nav.title} quick navigation`}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-ink-200 bg-surface px-1 pb-[env(safe-area-inset-bottom)] pt-1 md:hidden print:hidden"
    >
      <ul className="flex">
        {barItems.map(({ label, to, end = false, icon }) => (
          <li key={label} className="min-w-0 flex-1">
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) => `rounded-lg ${ITEM} ${tone(isActive)}`}
            >
              {({ isActive }) => (
                <BarContent icon={icon} label={label} active={isActive} unread={unreadFor(label)} />
              )}
            </NavLink>
          </li>
        ))}
        {moreItems.length > 0 && (
          <li className="min-w-0 flex-1">
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={open}
              onClick={() => setOpenedOnPath(pathname)}
              className={`rounded-lg ${ITEM} ${tone(inMore)}`}
            >
              <BarContent icon={Ellipsis} label="More" active={inMore} unread={unreadInMore} />
            </button>
          </li>
        )}
      </ul>

      {open && (
        <Dialog open onClose={close} title="More" closeButton>
          <ul className="space-y-1">
            {moreItems.map(({ label, to, icon: Icon }) => (
              <li key={label}>
                <NavLink
                  to={to}
                  onClick={close}
                  className={({ isActive }) =>
                    `${SHEET_ITEM} ${isActive ? 'bg-brand-100 text-brand-700' : ''}`
                  }
                >
                  <span className="relative">
                    <Icon aria-hidden="true" className="size-6" />
                    <UnreadBadge count={unreadFor(label)} />
                  </span>
                  {label}
                  <UnreadText count={unreadFor(label)} />
                </NavLink>
              </li>
            ))}
            <li className="border-t border-ink-200 pt-1">
              <ThemeToggle withLabel className={SHEET_ITEM} />
            </li>
            <InstallButton as="li" className={SHEET_ITEM} />
            <li>
              <button type="button" onClick={() => dispatch(signOut())} className={SHEET_ITEM}>
                <LogOut aria-hidden="true" className="size-6" />
                Sign out
              </button>
            </li>
          </ul>
        </Dialog>
      )}
    </nav>
  );
}
