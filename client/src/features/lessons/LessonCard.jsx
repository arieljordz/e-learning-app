import { Link } from 'react-router';
import { TYPE_LABELS } from './labels.js';

/** A lesson in a student's list. The link covers the whole card but reads as just the title. */
export default function LessonCard({ lesson, as: Heading = 'h2' }) {
  return (
    <li className="relative flex flex-col rounded-xl bg-surface p-5 shadow-sm ring-1 ring-ink-200 hover:ring-brand-500">
      <p className="text-xs font-medium text-brand-700">
        {[TYPE_LABELS[lesson.type], lesson.subject?.name].filter(Boolean).join(' · ')}
      </p>
      <Heading className="mt-1 font-semibold text-ink-900">
        <Link to={`/student/lessons/${lesson.id}`} className="after:absolute after:inset-0">
          {lesson.title}
        </Link>
      </Heading>
      {lesson.description && (
        <p className="mt-1 line-clamp-3 text-sm text-ink-700">{lesson.description}</p>
      )}
      {lesson.teacher && (
        <p className="mt-auto pt-3 text-xs text-ink-500">By {lesson.teacher.name}</p>
      )}
    </li>
  );
}
