import { Link } from 'react-router';
import SubjectCover, { SubjectName } from '../subjects/SubjectCover.jsx';
import { TYPE_LABELS } from './labels.js';

/**
 * A lesson in a student's list: a row on phones, a tall card on wider screens.
 * The link covers the whole card but reads as just the title.
 */
export default function LessonCard({ lesson, as: Heading = 'h2' }) {
  const type = TYPE_LABELS[lesson.type];
  return (
    <li className="group relative flex items-center gap-4 rounded-xl has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-brand-600 sm:flex-col sm:items-stretch sm:gap-3">
      <SubjectCover subject={lesson.subject?.name} className="h-22 w-19 sm:h-36 sm:w-full" />
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <SubjectName subject={lesson.subject?.name} className="text-sm" />
        <Heading className="text-lg font-bold leading-snug text-ink-900 sm:text-xl">
          <Link
            to={`/student/lessons/${lesson.id}`}
            className="underline-offset-2 outline-none after:absolute after:inset-0 group-hover:underline"
          >
            {lesson.title}
          </Link>
        </Heading>
        {lesson.description && (
          <p className="mt-1 hidden text-ink-700 sm:line-clamp-3">{lesson.description}</p>
        )}
        <p className="mt-0.5 text-sm text-ink-500">
          {lesson.teacher ? `${type} by ${lesson.teacher.name}` : type}
        </p>
      </div>
    </li>
  );
}
