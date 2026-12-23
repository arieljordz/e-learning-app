import { LoaderCircle } from 'lucide-react';
import ButtonContent from './ButtonContent.jsx';
import { buttonClass } from './buttonClass.js';

/** Spins in place of the button's icon. Stays still when reduced motion is on. */
function LoadingIcon({ className }) {
  return (
    <LoaderCircle
      aria-hidden="true"
      className={`${className} animate-spin motion-reduce:animate-none`}
    />
  );
}

/**
 * Accessible button. Defaults to type="button" to avoid accidental form submits.
 * `icon` and `iconEnd` take a Lucide icon to show before or after the label.
 * `loading` shows a spinner in place of `icon` and disables the button. Change the
 * label too: the spinner is hidden from screen readers.
 */
export default function Button({
  variant,
  size,
  type = 'button',
  className = '',
  disabled = false,
  loading = false,
  icon,
  iconEnd,
  children,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      // Full opacity while loading, so it looks busy rather than unavailable.
      className={buttonClass({
        variant,
        size,
        className: loading ? `${className} disabled:opacity-100!` : className,
      })}
      {...props}
    >
      <ButtonContent icon={loading ? LoadingIcon : icon} iconEnd={iconEnd}>
        {children}
      </ButtonContent>
    </button>
  );
}
