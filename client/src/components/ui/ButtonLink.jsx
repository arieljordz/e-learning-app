import { Link } from 'react-router';
import { buttonClass } from './buttonClass.js';

/** Navigation styled as a button. */
export default function ButtonLink({ variant, size, className, ...props }) {
  return <Link className={buttonClass({ variant, size, className })} {...props} />;
}
