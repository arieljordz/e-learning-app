/** Surface container. `as` lets callers pick the semantic element. */
export default function Card({ as: Element = 'div', className = '', ...props }) {
  return (
    <Element
      className={`rounded-xl bg-surface p-5 shadow-sm ring-1 ring-ink-200 sm:p-6 ${className}`}
      {...props}
    />
  );
}
