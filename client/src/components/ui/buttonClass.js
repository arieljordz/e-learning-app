const VARIANTS = {
  primary: 'bg-fill text-white hover:bg-fill-strong',
  secondary: 'bg-surface text-ink-900 ring-1 ring-inset ring-ink-400 hover:bg-brand-50',
  ghost: 'text-brand-700 hover:bg-brand-100',
  danger: 'bg-fill-danger text-white hover:bg-fill-danger-strong',
};

/** Every size is at least 44px high, so it is easy to tap. */
const SIZES = {
  sm: 'min-h-11 px-4 text-base',
  md: 'min-h-12 px-5 text-base',
  icon: 'size-11 shrink-0',
};

export const buttonClass = ({ variant = 'primary', size = 'md', className = '' }) =>
  `inline-flex items-center justify-center gap-2 rounded-lg text-center font-semibold leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]} ${className}`;
