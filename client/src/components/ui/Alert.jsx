const TONES = {
  error: 'bg-red-50 text-red-800 ring-red-600/20',
  success: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  info: 'bg-brand-50 text-brand-700 ring-brand-500/20',
  warning: 'bg-amber-50 text-amber-900 ring-amber-600/20',
};

/**
 * Inline message. Errors use role="alert" (announced immediately);
 * other tones use role="status" (polite).
 */
export default function Alert({ tone = 'info', title, children, onDismiss, className = '' }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start justify-between gap-3 rounded-lg p-3 text-sm ring-1 ring-inset ${TONES[tone]} ${className}`}
    >
      <div>
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={title ? 'mt-1' : ''}>{children}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="rounded px-1 text-current opacity-70 hover:opacity-100"
        >
          <span aria-hidden="true">×</span>
          <span className="sr-only">Dismiss</span>
        </button>
      )}
    </div>
  );
}
