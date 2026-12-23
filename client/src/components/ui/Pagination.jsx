import { ChevronLeft, ChevronRight } from 'lucide-react';
import Button from './Button.jsx';

/** Previous/next pagination with a live "page x of y" summary. */
export default function Pagination({ pagination, onPageChange, label = 'Pagination' }) {
  if (!pagination) return null;
  const { page, totalPages, total } = pagination;

  return (
    <nav
      aria-label={label}
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-4"
    >
      <p className="text-ink-500" aria-live="polite">
        Page {page} of {totalPages}, {total} total
      </p>
      <div className="flex gap-2">
        <Button
          icon={ChevronLeft}
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
        >
          Previous
        </Button>
        <Button
          iconEnd={ChevronRight}
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
