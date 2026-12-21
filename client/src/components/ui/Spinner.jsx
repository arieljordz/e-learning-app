/** Loading indicator with an accessible label. */
export default function Spinner({ label = 'Loading' }) {
  return (
    <div role="status" className="flex items-center gap-3 py-3 text-sm text-ink-500">
      <span
        aria-hidden="true"
        className="size-4 animate-spin rounded-full border-2 border-ink-200 border-t-brand-600"
      />
      <span>{label}…</span>
    </div>
  );
}
