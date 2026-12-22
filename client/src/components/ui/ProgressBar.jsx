/** A plain bar. Always write the value next to it: the bar is hidden from screen readers. */
export default function ProgressBar({ percent }) {
  return (
    <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-brand-100">
      <div
        className="h-full rounded-full bg-brand-600 print:[print-color-adjust:exact]"
        style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
      />
    </div>
  );
}
