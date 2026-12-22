/** Form buttons that stay in view at the bottom of the screen while editing. */
export default function SaveBar({ children }) {
  return (
    <div className="sticky bottom-[calc(var(--bottom-nav)+0.5rem)] z-20 flex justify-end gap-2 rounded-xl bg-surface p-2 shadow-lg ring-1 ring-ink-200 max-sm:*:flex-1 max-sm:*:px-2">
      {children}
    </div>
  );
}
