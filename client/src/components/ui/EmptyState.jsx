export default function EmptyState({ title, children }) {
  return (
    <div className="rounded-lg border border-dashed border-ink-200 px-4 py-10 text-center">
      <p className="font-medium text-ink-900">{title}</p>
      {children && <div className="mt-1 text-sm text-ink-500">{children}</div>}
    </div>
  );
}
