import { useId } from 'react';
import { errorClass, fieldClass, labelClass } from './fieldClass.js';

/** Labeled <textarea> with error text wired up via aria-describedby. */
export default function TextAreaField({ label, error, className = '', id, ...props }) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const errorId = error ? `${fieldId}-error` : undefined;

  return (
    <div className={className}>
      <label htmlFor={fieldId} className={labelClass}>
        {label}
      </label>
      <textarea
        id={fieldId}
        rows={3}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={errorId}
        className={fieldClass(error, 'mt-1 min-h-12 py-2.5')}
        {...props}
      />
      {error && (
        <p id={errorId} className={errorClass}>
          {error}
        </p>
      )}
    </div>
  );
}
