export default function EmptyState({ title, children }) {
  return (
    <div className="rounded-lg border border-dashed border-ink-400 px-4 py-10 text-center">
      <p className="text-lg font-semibold text-ink-900">{title}</p>
      {children && <div className="mt-1 text-ink-500">{children}</div>}
    </div>
  );
}
