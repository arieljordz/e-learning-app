/** Checkbox whose whole label is an easy tap target. */
export default function CheckboxField({ label, className = '', ...props }) {
  return (
    <label className={`flex min-h-11 cursor-pointer items-center gap-3 text-ink-900 ${className}`}>
      <input type="checkbox" className="size-5 shrink-0 accent-brand-600" {...props} />
      {label}
    </label>
  );
}
