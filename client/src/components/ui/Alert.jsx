import { X } from 'lucide-react';

const TONES = {
  error: 'bg-danger-50 text-danger-700 ring-danger-600/20',
  success: 'bg-success-50 text-success-700 ring-success-600/20',
  info: 'bg-brand-100 text-brand-700 ring-brand-500/20',
  warning: 'bg-warning-50 text-warning-700 ring-warning-600/20',
};

/**
 * Inline message. Errors use role="alert" (announced immediately);
 * other tones use role="status" (polite).
 */
export default function Alert({ tone = 'info', title, children, onDismiss, className = '' }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start justify-between gap-3 rounded-lg p-4 ring-1 ring-inset ${TONES[tone]} ${className}`}
    >
      <div className="min-w-0 [overflow-wrap:anywhere]">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-1' : ''}>{children}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          aria-label="Dismiss"
          onClick={onDismiss}
          className="-m-2.5 flex size-11 shrink-0 items-center justify-center rounded-lg"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      )}
    </div>
  );
}
