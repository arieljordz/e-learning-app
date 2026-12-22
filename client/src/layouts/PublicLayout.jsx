import { Link, Outlet } from 'react-router';

/** Layout for public pages (landing; login arrives in Phase 2). */
export default function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-ink-200 bg-surface">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="text-lg font-bold tracking-tight text-ink-900">
            Learn<span className="text-brand-600">Hub</span>
          </Link>
        </div>
      </header>
      <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        <Outlet />
      </main>
      <footer className="border-t border-ink-200 py-6 text-center text-xs text-ink-500">
        LearnHub e-learning platform
      </footer>
    </div>
  );
}
