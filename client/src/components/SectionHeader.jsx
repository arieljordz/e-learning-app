import { Link } from 'react-router';

/** Section heading with a link to the full page. */
export default function SectionHeader({ id, title, to, children }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 id={id} className="text-xl font-bold text-ink-900">
        {title}
      </h2>
      {to && (
        <Link
          to={to}
          className="inline-flex min-h-11 shrink-0 items-center font-semibold text-brand-700 hover:underline"
        >
          {children}
        </Link>
      )}
    </div>
  );
}
