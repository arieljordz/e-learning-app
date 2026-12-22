import { useEffect, useEffectEvent, useState } from 'react';
import { CircleCheck, X } from 'lucide-react';

const VISIBLE_MS = 8_000;

/**
 * Brief confirmation above the page. Closes by itself, but not while it is
 * hovered or focused. Use Alert for errors: those must stay until fixed.
 */
export default function Toast({ message, onDismiss }) {
  const [paused, setPaused] = useState(false);
  const dismiss = useEffectEvent(() => onDismiss());

  useEffect(() => {
    if (!message || paused) return undefined;
    const timer = setTimeout(dismiss, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [message, paused]);

  return (
    <div
      role="status"
      className="pointer-events-none fixed m-0! inset-x-4 bottom-[calc(var(--bottom-nav)+1rem)] z-40 flex justify-center"
    >
      {message && (
        <div
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
          className="pointer-events-auto flex max-w-lg items-center gap-3 rounded-xl bg-inverse py-1.5 pl-4 pr-1.5 text-white shadow-xl"
        >
          <CircleCheck aria-hidden="true" className="size-5 shrink-0" />
          <p className="min-w-0 py-1.5 [overflow-wrap:anywhere]">{message}</p>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={onDismiss}
            className="flex size-11 shrink-0 items-center justify-center rounded-lg outline-white hover:bg-white/15"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
      )}
    </div>
  );
}
