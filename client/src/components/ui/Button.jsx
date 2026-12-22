import { buttonClass } from './buttonClass.js';

/** Accessible button. Defaults to type="button" to avoid accidental form submits. */
export default function Button({ variant, size, type = 'button', className, ...props }) {
  return <button type={type} className={buttonClass({ variant, size, className })} {...props} />;
}
