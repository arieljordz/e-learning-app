import { z } from 'zod';
import { Lesson } from '../lessons/lesson.model.js';
import { hasReadableText } from '../lessons/lessonContent.js';
import { createLesson } from '../lessons/lessons.service.js';
import { createLessonBodySchema } from '../lessons/lessons.validation.js';
import { Quiz } from '../quizzes/quiz.model.js';
import { createQuiz } from '../quizzes/quizzes.service.js';
import { createQuizBodySchema } from '../quizzes/quizzes.validation.js';
import { Subject } from '../subjects/subject.model.js';
import { createSubject } from '../subjects/subjects.service.js';
import { createSubjectBodySchema } from '../subjects/subjects.validation.js';

const IGNORE_CASE = { locale: 'en', strength: 2 };

const hasUnique = (key) => (items) =>
  new Set(items.map((item) => item[key].toLowerCase())).size === items.length;

// The same rules as the API, so an import can't store what a teacher couldn't.
const lessonSchema = createLessonBodySchema.omit({ subjectId: true, classIds: true }).extend({
  content: createLessonBodySchema.shape.content.refine(hasReadableText, 'Add some content.'),
  quizzes: z
    .array(createQuizBodySchema)
    .refine(hasUnique('title'), 'Quiz titles must be different within a lesson.'),
});

const contentSchema = z
  .array(
    createSubjectBodySchema.extend({
      lessons: z
        .array(lessonSchema)
        .refine(hasUnique('title'), 'Lesson titles must be different within a subject.'),
    }),
  )
  .min(1, 'There is no content to import.')
  .refine(hasUnique('name'), 'Subject names must be different.');

/** Check all content before anything is written. Throws one error listing every problem. */
export function parseContent(content) {
  const result = contentSchema.safeParse(content);
  if (result.success) return result.data;
  const issues = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
  throw new Error(`Invalid content:\n${issues.join('\n')}`);
}

/**
 * Add subjects, lessons, and quizzes that don't exist yet, owned by `actor`.
 * Lessons and quizzes start as drafts. Existing items are matched by title
 * (ignoring case) and never changed, so an interrupted import can be run again.
 * An archived subject or lesson was put away on purpose: nothing is added to it.
 *
 * Without `apply` nothing is written. `actor` may then be null (not created yet).
 * @returns {Promise<Array<{ kind: string, title: string, action: string }>>}
 */
export async function importContent(content, { actor, apply = false }) {
  const subjects = parseContent(content);
  const context = { actor };
  const report = [];
  const add = (kind, title, action) => report.push({ kind, title, action });

  for (const { lessons, ...subject } of subjects) {
    const matches = await Subject.find({ name: subject.name }).collation(IGNORE_CASE).lean();
    const active = matches.find((match) => !match.isArchived);
    if (!active && matches.length > 0) {
      add('subject', subject.name, 'skipped (archived)');
      continue;
    }
    let subjectId = active?._id;
    if (!active && apply) subjectId = (await createSubject(subject, context)).id;
    add('subject', subject.name, active ? 'exists' : 'create');

    for (const { quizzes, ...lesson } of lessons) {
      const existing =
        subjectId && actor
          ? await Lesson.findOne({ subjectId, teacherId: actor.id, title: lesson.title })
              .collation(IGNORE_CASE)
              .lean()
          : null;
      if (existing?.status === 'archived') {
        add('lesson', lesson.title, 'skipped (archived)');
        continue;
      }
      let lessonId = existing?._id;
      if (!existing && apply) {
        lessonId = (
          await createLesson({ ...lesson, subjectId: String(subjectId), classIds: [] }, context)
        ).id;
      }
      add('lesson', lesson.title, existing ? 'exists' : 'create');

      for (const quiz of quizzes) {
        const found =
          lessonId && (await Quiz.exists({ lessonId, title: quiz.title }).collation(IGNORE_CASE));
        if (!found && apply) await createQuiz(String(lessonId), quiz, context);
        add('quiz', quiz.title, found ? 'exists' : 'create');
      }
    }
  }
  return report;
}
