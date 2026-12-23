import { Link } from 'react-router';
import ButtonContent from './ButtonContent.jsx';
import { buttonClass } from './buttonClass.js';

/** Navigation styled as a button. Takes the same icons as Button. */
export default function ButtonLink({
  variant,
  size,
  className,
  icon,
  iconEnd,
  children,
  ...props
}) {
  return (
    <Link className={buttonClass({ variant, size, className })} {...props}>
      <ButtonContent icon={icon} iconEnd={iconEnd}>
        {children}
      </ButtonContent>
    </Link>
  );
}
