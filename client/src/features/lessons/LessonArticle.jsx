import { TYPE_LABELS } from './labels.js';
import RichTextContent from './RichTextContent.jsx';

/** A lesson as students read it. Also used for teacher previews. */
export default function LessonArticle({ lesson }) {
  const details = [TYPE_LABELS[lesson.type], lesson.subject?.name, lesson.category];

  return (
    <article className="mx-auto max-w-3xl">
      <header className="border-b border-ink-200 pb-6">
        <p className="text-sm font-medium text-brand-700">{details.filter(Boolean).join(' · ')}</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink-900 [overflow-wrap:anywhere]">
          {lesson.title || 'Untitled lesson'}
        </h1>
        {lesson.description && <p className="mt-3 text-lg text-ink-700">{lesson.description}</p>}
        {lesson.teacher && <p className="mt-3 text-sm text-ink-500">By {lesson.teacher.name}</p>}
      </header>
      <div className="pt-6">
        <RichTextContent html={lesson.content} />
      </div>
    </article>
  );
}
