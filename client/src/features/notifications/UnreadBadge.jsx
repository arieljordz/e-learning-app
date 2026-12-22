/** Unread count on the corner of an icon; the icon's parent must be `relative`. */
export function UnreadBadge({ count }) {
  if (!count) return null;
  return (
    <span
      aria-hidden="true"
      className="absolute -right-2 -top-1.5 min-w-5 rounded-full bg-fill-danger px-1 text-center text-xs font-bold leading-5 text-white"
    >
      {count > 9 ? '9+' : count}
    </span>
  );
}

/** The same count for screen readers. Goes right after the label. */
export function UnreadText({ count }) {
  return count ? <span className="sr-only">, {count} unread</span> : null;
}
