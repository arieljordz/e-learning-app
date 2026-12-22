import { ChevronLeft } from 'lucide-react';
import { Link } from 'react-router';

/** Link to the page above this one. */
export default function BackLink({ to, children }) {
  return (
    <Link
      to={to}
      className="-ml-1 inline-flex min-h-11 items-center gap-1 pr-2 font-semibold text-brand-700 hover:underline"
    >
      <ChevronLeft aria-hidden="true" className="size-5 shrink-0" />
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </Link>
  );
}
