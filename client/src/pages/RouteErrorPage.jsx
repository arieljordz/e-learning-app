import { Link } from 'react-router';

/** Fallback when a route throws during render. Never shows technical details. */
export default function RouteErrorPage() {
  return (
    <main
      role="alert"
      className="flex min-h-dvh flex-col items-center justify-center px-4 text-center"
    >
      <h1 className="text-3xl font-extrabold tracking-tight text-ink-900">Something went wrong</h1>
      <p className="mt-2 text-ink-500">Please reload the page or return home.</p>
      <Link
        to="/"
        className="mt-4 inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
      >
        Back to home
      </Link>
    </main>
  );
}
