import { Link } from 'react-router';

export default function NotFoundPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <h1 className="text-3xl font-extrabold tracking-tight text-ink-900">Page not found</h1>
      <p className="mt-2 text-ink-500">The page you are looking for does not exist or has moved.</p>
      <Link
        to="/"
        className="mt-4 inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
      >
        Back to home
      </Link>
    </main>
  );
}
