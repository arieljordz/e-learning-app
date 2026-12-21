import { useId } from 'react';

/**
 * Labeled input with hint and error text wired up via aria-describedby.
 * Pass every native input prop through (type, autoComplete, required, ...).
 */
export default function TextField({ label, error, hint, className = '', id, ...inputProps }) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;

  return (
    <div className={className}>
      <label htmlFor={inputId} className="block text-sm font-medium text-ink-900">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
        className={`mt-1 block h-10 w-full rounded-lg border bg-white px-3 text-sm text-ink-900 placeholder:text-ink-500 ${
          error ? 'border-red-500' : 'border-ink-200 focus:border-brand-500'
        }`}
        {...inputProps}
      />
      {hint && !error && (
        <p id={hintId} className="mt-1 text-xs text-ink-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
