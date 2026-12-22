const LAYOUTS = {
  rows: { list: 'divide-y divide-ink-200', item: 'flex items-center gap-4 py-4', count: 5 },
  cards: { list: 'grid gap-6 sm:grid-cols-2 xl:grid-cols-3', item: 'space-y-3', count: 3 },
};

/** Placeholder shaped like the content that is loading, so the page doesn't jump. */
export default function Skeleton({ label, layout = 'rows' }) {
  const { list, item, count } = LAYOUTS[layout];
  return (
    <div role="status">
      <span className="sr-only">{label}…</span>
      <div aria-hidden="true" className={`animate-pulse ${list}`}>
        {Array.from({ length: count }, (_, index) => (
          <div key={index} className={item}>
            {layout === 'cards' && <div className="h-36 rounded-xl bg-ink-200" />}
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/2 rounded bg-ink-200" />
              <div className="h-3 w-3/4 rounded bg-ink-200" />
            </div>
            {layout === 'rows' && <div className="h-7 w-20 rounded bg-ink-200" />}
          </div>
        ))}
      </div>
    </div>
  );
}
