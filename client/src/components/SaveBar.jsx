/**
 * Form buttons that stay in view at the bottom of the screen while editing. On a
 * phone held sideways they wait at the end, to leave room for the form.
 */
export default function SaveBar({ children }) {
  return (
    <div className="bottom-[calc(var(--bottom-nav)+0.5rem)] z-20 flex justify-end [@media(height>=30rem)]:sticky gap-2 rounded-xl bg-surface p-2 shadow-lg ring-1 ring-ink-200 max-sm:*:flex-1 max-sm:*:px-2">
      {children}
    </div>
  );
}
