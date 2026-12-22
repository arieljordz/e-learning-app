import { subjectTheme } from './subjectTheme.js';

/** Decorative book cover in the subject's color. Size it with `className`. */
export default function SubjectCover({ subject, className = '' }) {
  const { color, path, ellipses } = subjectTheme(subject);
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 96 104"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ backgroundColor: `var(--color-subject-${color})` }}
      className={`block shrink-0 rounded-l-md rounded-r-xl text-white/80 shadow-[inset_7px_0_0_rgb(255_255_255/0.35)] ${className}`}
    >
      <path d={path} />
      {ellipses &&
        [0, 60, 120].map((angle) => (
          <ellipse
            key={angle}
            cx="48"
            cy="52"
            rx="34"
            ry="13"
            transform={`rotate(${angle} 48 52)`}
          />
        ))}
    </svg>
  );
}

/** Subject name in its cover color. */
export function SubjectName({ subject, className = '' }) {
  if (!subject) return null;
  return (
    <p
      style={{
        color: `color-mix(in oklab, var(--color-subject-${subjectTheme(subject).color}), white var(--subject-lighten))`,
      }}
      className={`font-semibold ${className}`}
    >
      {subject}
    </p>
  );
}
