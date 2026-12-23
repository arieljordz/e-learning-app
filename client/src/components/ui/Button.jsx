import ButtonContent from './ButtonContent.jsx';
import { buttonClass } from './buttonClass.js';

/**
 * Accessible button. Defaults to type="button" to avoid accidental form submits.
 * `icon` and `iconEnd` take a Lucide icon to show before or after the label.
 */
export default function Button({
  variant,
  size,
  type = 'button',
  className,
  icon,
  iconEnd,
  children,
  ...props
}) {
  return (
    <button type={type} className={buttonClass({ variant, size, className })} {...props}>
      <ButtonContent icon={icon} iconEnd={iconEnd}>
        {children}
      </ButtonContent>
    </button>
  );
}
