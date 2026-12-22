/** Shared look of inputs, selects, and textareas. 16px text stops iPhones zooming in on focus. */
export const fieldClass = (error, className = '') =>
  `block w-full rounded-lg border bg-surface px-3 text-base text-ink-900 placeholder:text-ink-500 disabled:opacity-60 ${
    error ? 'border-danger-600' : 'border-ink-400 focus:border-brand-600'
  } ${className}`;

export const labelClass = 'block font-medium text-ink-900';
export const errorClass = 'mt-1 text-sm font-medium text-danger-700';
