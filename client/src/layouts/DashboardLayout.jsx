import { Suspense, useMemo, useState } from 'react';
import { Outlet } from 'react-router';
import Skeleton from '../components/ui/Skeleton.jsx';
import { useUnreadAlerts } from '../features/notifications/useUnreadAlerts.js';
import { NAVIGATION } from './navigation.js';
import PhoneNav from './PhoneNav.jsx';
import SideNav from './SideNav.jsx';

const PADDED =
  'px-4 pb-[calc(var(--bottom-nav)+2rem)] pt-6 sm:px-6 md:py-8 lg:px-10 lg:py-10 print:p-0 [&>*]:mx-auto [&>*]:max-w-6xl';

/**
 * Shell for signed-in areas: a bottom bar on phones, a slim rail on tablets, and
 * a sidebar on laptops. Navigation differs by role. A page can ask for the whole
 * screen with useFocusedLayout, as a running quiz does.
 */
export default function DashboardLayout({ role }) {
  const nav = NAVIGATION[role];
  const [unreadAlerts, setUnreadAlerts] = useUnreadAlerts();
  const [focused, setFocused] = useState(false);
  const context = useMemo(() => ({ setFocused, setUnreadAlerts }), [setUnreadAlerts]);

  return (
    <div
      className={
        focused
          ? ''
          : 'max-md:[--bottom-nav:calc(3.75rem+env(safe-area-inset-bottom))] md:flex md:items-start'
      }
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-3 focus:shadow"
      >
        Skip to content
      </a>
      {!focused && <SideNav nav={nav} unreadAlerts={unreadAlerts} />}
      <main
        id="main-content"
        tabIndex={-1}
        className={`min-w-0 flex-1 outline-none ${focused ? '' : PADDED}`}
      >
        {/* Pages may be separate chunks; keep the shell in place while one loads. */}
        <Suspense fallback={<Skeleton label="Loading page" />}>
          <Outlet context={context} />
        </Suspense>
      </main>
      {!focused && <PhoneNav nav={nav} unreadAlerts={unreadAlerts} />}
    </div>
  );
}
