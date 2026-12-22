import { useId } from 'react';

/** Labeled <textarea> with error text wired up via aria-describedby. */
export default function TextAreaField({ label, error, className = '', id, ...props }) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const errorId = error ? `${fieldId}-error` : undefined;

  return (
    <div className={className}>
      <label htmlFor={fieldId} className="block text-sm font-medium text-ink-900">
        {label}
      </label>
      <textarea
        id={fieldId}
        rows={3}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={errorId}
        className={`mt-1 block w-full rounded-lg border bg-white px-3 py-2 text-sm text-ink-900 ${
          error ? 'border-red-500' : 'border-ink-200 focus:border-brand-500'
        }`}
        {...props}
      />
      {error && (
        <p id={errorId} className="mt-1 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
