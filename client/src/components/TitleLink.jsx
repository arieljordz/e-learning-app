import { Link } from 'react-router';

/** Name of a list item, linked to its page. */
export default function TitleLink({ to, children }) {
  return (
    <Link
      to={to}
      className="inline-flex min-h-11 items-center font-semibold text-ink-900 underline-offset-2 hover:text-brand-700 hover:underline"
    >
      {children}
    </Link>
  );
}
