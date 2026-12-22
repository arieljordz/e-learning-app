import { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { errorClass, fieldClass, labelClass } from './fieldClass.js';

/**
 * Labeled input with hint and error text wired up via aria-describedby.
 * Pass every native input prop through (type, autoComplete, required, ...).
 * Password fields get a button that shows what was typed.
 */
export default function TextField({
  label,
  error,
  hint,
  className = '',
  id,
  type = 'text',
  ...inputProps
}) {
  const generatedId = useId();
  const [revealed, setRevealed] = useState(false);
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const isPassword = type === 'password';
  const Icon = revealed ? EyeOff : Eye;

  return (
    <div className={className}>
      <label htmlFor={inputId} className={labelClass}>
        {label}
      </label>
      <div className="relative mt-1">
        <input
          id={inputId}
          type={isPassword && revealed ? 'text' : type}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
          className={fieldClass(error, `h-12 ${isPassword ? 'pr-13' : ''}`)}
          {...inputProps}
        />
        {isPassword && (
          <button
            type="button"
            aria-label={revealed ? 'Hide password' : 'Show password'}
            onClick={() => setRevealed((current) => !current)}
            className="absolute inset-y-0.5 right-0.5 flex w-11 items-center justify-center rounded-md text-ink-500 hover:text-ink-900"
          >
            <Icon aria-hidden="true" className="size-5" />
          </button>
        )}
      </div>
      {hint && !error && (
        <p id={hintId} className="mt-1 text-sm text-ink-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={errorClass}>
          {error}
        </p>
      )}
    </div>
  );
}
