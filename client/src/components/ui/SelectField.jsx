import { useId } from 'react';
import { errorClass, fieldClass, labelClass } from './fieldClass.js';

/** Labeled native <select>. `options` is [{ value, label }]. */
export default function SelectField({ label, options, error, className = '', id, ...selectProps }) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const errorId = error ? `${selectId}-error` : undefined;

  return (
    <div className={className}>
      <label htmlFor={selectId} className={labelClass}>
        {label}
      </label>
      <select
        id={selectId}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={errorId}
        className={fieldClass(error, 'mt-1 h-12')}
        {...selectProps}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p id={errorId} className={errorClass}>
          {error}
        </p>
      )}
    </div>
  );
}
