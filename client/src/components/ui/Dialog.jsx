import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import Button from './Button.jsx';

/**
 * Modal dialog built on the native <dialog> element, which provides focus
 * trapping, Escape to close, and an inert background without extra libraries.
 * On phones it sits at the bottom, within reach of the thumb. Set `closeButton`
 * when the content has no button that closes it. While `locked`, nothing closes it.
 */
export default function Dialog({
  open,
  onClose,
  locked = false,
  title,
  description,
  closeButton,
  children,
}) {
  const ref = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      // jsdom does not implement showModal(); fall back to the open attribute.
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!locked) onClose();
      }}
      onKeyDown={(event) => {
        // Browsers let a second Escape through, even when `cancel` is prevented.
        if (locked && event.key === 'Escape') event.preventDefault();
      }}
      onClose={() => {
        // On Android, the Back button can still close it.
        if (locked) ref.current?.showModal();
      }}
      onClick={(event) => {
        // Click on the backdrop (the dialog element itself) closes it.
        if (event.target === ref.current && !locked) onClose();
      }}
      className="mx-auto mb-0 mt-auto max-h-[90dvh] w-full max-w-none rounded-t-2xl bg-surface p-0 text-ink-900 shadow-xl backdrop:bg-overlay sm:m-auto sm:w-[calc(100%-2rem)] sm:max-w-lg sm:rounded-2xl"
    >
      {open && (
        <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 id={titleId} className="text-xl font-bold text-ink-900">
              {title}
            </h2>
            {closeButton && (
              <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose}>
                <X aria-hidden="true" className="size-6" />
              </Button>
            )}
          </div>
          {description && (
            <p id={descriptionId} className="mt-1 text-ink-500">
              {description}
            </p>
          )}
          <div className="mt-4">{children}</div>
        </div>
      )}
    </dialog>
  );
}
