import Button from './Button.jsx';

/** Previous/next pagination with a live "page x of y" summary. */
export default function Pagination({ pagination, onPageChange, label = 'Pagination' }) {
  if (!pagination) return null;
  const { page, totalPages, total } = pagination;

  return (
    <nav aria-label={label} className="flex items-center justify-between gap-4 pt-4 text-sm">
      <p className="text-ink-500" aria-live="polite">
        Page {page} of {totalPages} · {total} total
      </p>
      <div className="flex gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
        >
          Previous
        </Button>
        <Button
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
