import { Outlet } from 'react-router';
import ThemeToggle from '../features/appearance/ThemeToggle.jsx';
import InstallButton from '../features/install/InstallButton.jsx';
import Brand from './Brand.jsx';

/** Layout for the landing page and the required password change. */
export default function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-ink-200 bg-surface">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Brand />
          <div className="flex items-center gap-1">
            <InstallButton />
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main
        id="main-content"
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12"
      >
        <Outlet />
      </main>
      <footer className="border-t border-ink-200 px-4 py-6 text-center text-sm text-ink-500">
        LearnHub e-learning platform
      </footer>
    </div>
  );
}
