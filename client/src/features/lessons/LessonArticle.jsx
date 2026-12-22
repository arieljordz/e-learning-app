import SubjectCover, { SubjectName } from '../subjects/SubjectCover.jsx';
import { TYPE_LABELS } from './labels.js';
import RichTextContent from './RichTextContent.jsx';

/** A lesson as students read it. Also used for teacher previews. */
export default function LessonArticle({ lesson }) {
  const type = TYPE_LABELS[lesson.type];

  return (
    <article className="max-w-[42rem]">
      <header className="flex items-start gap-4 sm:gap-5">
        <SubjectCover subject={lesson.subject?.name} className="h-22 w-19 sm:h-30 sm:w-26" />
        <div className="min-w-0 self-center [overflow-wrap:anywhere]">
          <SubjectName subject={lesson.subject?.name} />
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-ink-900 sm:text-4xl">
            {lesson.title || 'Untitled lesson'}
          </h1>
          <p className="mt-1 text-ink-500">
            {lesson.teacher ? `${type} by ${lesson.teacher.name}` : type}
            {lesson.category && `, ${lesson.category}`}
          </p>
        </div>
      </header>
      {lesson.description && (
        <p className="mt-6 text-xl leading-relaxed text-ink-700 [overflow-wrap:anywhere]">
          {lesson.description}
        </p>
      )}
      <div className="mt-6">
        <RichTextContent html={lesson.content} />
      </div>
    </article>
  );
}
