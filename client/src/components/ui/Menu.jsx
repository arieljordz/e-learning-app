import { useEffect, useRef, useState } from 'react';
import { Ellipsis } from 'lucide-react';
import ButtonContent from './ButtonContent.jsx';
import { buttonClass } from './buttonClass.js';

const ITEM_TONES = { default: 'text-ink-900', danger: 'text-danger-700' };

/**
 * "More actions" button with a short list of buttons.
 * @param {{ label: string, items: { text: string, label: string, icon?: import('react').ElementType, tone?: 'danger', onSelect: () => void }[] }} props
 */
export default function Menu({ label, items }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    // Rows near the bottom of the screen would otherwise open their menu out of view.
    listRef.current?.scrollIntoView?.({ block: 'nearest' });
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative"
      onBlur={(event) => {
        // Tabbing past the last item closes the menu.
        if (event.relatedTarget && !rootRef.current?.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className={buttonClass({ variant: 'ghost', size: 'icon' })}
      >
        <Ellipsis aria-hidden="true" className="size-6" />
      </button>
      {open && (
        <ul
          ref={listRef}
          className="absolute right-0 top-full z-20 mt-1 w-max max-w-[80vw] rounded-xl bg-surface p-1.5 shadow-xl ring-1 ring-ink-200"
        >
          {items.map((item) => (
            <li key={item.text}>
              <button
                type="button"
                aria-label={item.label}
                onClick={() => {
                  setOpen(false);
                  // Return focus here after the dialog that the action may open.
                  buttonRef.current?.focus();
                  item.onSelect();
                }}
                className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left font-medium hover:bg-brand-50 ${ITEM_TONES[item.tone ?? 'default']}`}
              >
                <ButtonContent icon={item.icon}>{item.text}</ButtonContent>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
