import { useId } from 'react';

/** Labeled native <select>. `options` is [{ value, label }]. */
export default function SelectField({ label, options, error, className = '', id, ...selectProps }) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const errorId = error ? `${selectId}-error` : undefined;

  return (
    <div className={className}>
      <label htmlFor={selectId} className="block text-sm font-medium text-ink-900">
        {label}
      </label>
      <select
        id={selectId}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={errorId}
        className={`mt-1 block h-10 w-full rounded-lg border bg-white px-3 text-sm text-ink-900 ${
          error ? 'border-red-500' : 'border-ink-200'
        }`}
        {...selectProps}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p id={errorId} className="mt-1 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
