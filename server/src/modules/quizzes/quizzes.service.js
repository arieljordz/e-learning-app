import { AppError } from '../../utils/AppError.js';
import { applyTransition, visibilityScope } from '../../utils/contentStatus.js';
import { buildPage, toSkip } from '../../utils/pagination.js';
import { escapeRegex } from '../../utils/validators.js';
import { getExtraAttempts } from '../attempts/allowances.service.js';
import { recordAudit } from '../audit/audit.service.js';
import { Lesson } from '../lessons/lesson.model.js';
import { canSeeLesson, findVisibleLesson } from '../lessons/lessons.service.js';
import { notifyStudents, safely } from '../notifications/notifications.service.js';
import { toStaffQuiz, toStaffQuizSummary, toStudentQuiz } from './quiz.dto.js';
import { Quiz } from './quiz.model.js';
import { toStoredQuestions } from './storedQuestions.js';

const REFERENCES = [
  { path: 'lessonId', select: 'title status' },
  { path: 'teacherId', select: 'firstName lastName' },
];

/** Lists need only each question's points; never load the answer key for them. */
const LIST_EXCLUDES =
  '-questions.prompt -questions.options -questions.correctOptionId -questions.acceptedAnswers ' +
  '-questions.explanation';

const notFound = () => AppError.notFound('Quiz not found.');

/** For staff-only routes: what a teacher or admin can see is also what they can edit. */
async function findManagedQuiz(id, actor) {
  const quiz = await Quiz.findOne({ $and: [{ _id: id }, visibilityScope(actor)] });
  if (!quiz) throw notFound();
  return quiz;
}

function assertHasQuestions(quiz) {
  if (quiz.questions.length === 0) {
    throw AppError.conflict('QUIZ_INCOMPLETE', 'A published quiz needs at least one question.');
  }
}

/**
 * A quiz that draws questions needs enough of them, worth the same: otherwise
 * some students could earn more points than others (P-50).
 */
function assertCanDraw({ questionsPerAttempt, questions }) {
  if (!questionsPerAttempt) return;
  const message =
    (questionsPerAttempt > questions.length &&
      `The quiz has only ${questions.length} questions to choose from.`) ||
    (questions.some(({ points }) => points !== questions[0].points) &&
      'Give every question the same points to ask a random selection.');
  if (!message) return;
  throw new AppError('Please check the submitted fields.', {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
    details: [{ path: 'questionsPerAttempt', message }],
  });
}

async function saveQuiz(quiz, action, { actor, ip }, metadata = {}) {
  await quiz.save();
  await recordAudit({
    actorId: actor.id,
    action,
    targetType: 'quiz',
    targetId: quiz._id,
    // Field names only: question content would put answer keys in the log.
    metadata: { title: quiz.title, ...metadata },
    ip,
  });
  return toStaffQuiz(await quiz.populate(REFERENCES));
}

/** Quizzes the requester may see, optionally for one lesson. */
export async function listQuizzes({ page, limit, q, status }, requester, { lessonId } = {}) {
  // Also hides published quizzes whose lesson the student can't open.
  if (lessonId) await findVisibleLesson(lessonId, requester);

  const conditions = [{ status: status ?? { $ne: 'archived' } }, visibilityScope(requester)];
  if (lessonId) conditions.push({ lessonId });
  if (q) conditions.push({ title: new RegExp(escapeRegex(q), 'i') });
  const filter = { $and: conditions };

  const [quizzes, total] = await Promise.all([
    Quiz.find(filter)
      .select(LIST_EXCLUDES)
      .sort({ updatedAt: -1, _id: -1 })
      .skip(toSkip({ page, limit }))
      .limit(limit)
      .populate(REFERENCES)
      .lean(),
    Quiz.countDocuments(filter),
  ]);
  const toDTO = requester.role === 'student' ? toStudentQuiz : toStaffQuizSummary;
  return buildPage({ items: quizzes.map(toDTO), total, page, limit });
}

/** A quiz this student can open: published, in a lesson they can see. Includes the answer key. */
export async function findAvailableQuiz(id, student) {
  const quiz = await Quiz.findOne({ _id: id, status: 'published' }).populate(REFERENCES).lean();
  if (!quiz?.lessonId || !(await canSeeLesson(quiz.lessonId._id, student))) throw notFound();
  return quiz;
}

export async function getQuiz(id, requester) {
  if (requester.role === 'student') {
    const available = await findAvailableQuiz(id, requester);
    return {
      ...toStudentQuiz(available),
      extraAttempts: await getExtraAttempts(available._id, requester.id),
    };
  }
  const quiz = await Quiz.findOne({ $and: [{ _id: id }, visibilityScope(requester)] })
    .populate(REFERENCES)
    .lean();
  if (!quiz) throw notFound();
  return toStaffQuiz(quiz);
}

export async function createQuiz(lessonId, input, context) {
  const lesson = await findVisibleLesson(lessonId, context.actor);
  if (lesson.status === 'archived') {
    throw AppError.conflict('LESSON_ARCHIVED', 'Restore the lesson before adding a quiz.');
  }
  const quiz = new Quiz({
    ...input,
    questions: toStoredQuestions(input.questions),
    lessonId: lesson._id,
    teacherId: lesson.teacherId,
  });
  assertCanDraw(quiz);
  return saveQuiz(quiz, 'quiz.created', context);
}

/** Edits never affect attempts already started: those grade against a snapshot. */
export async function updateQuiz(id, changes, context) {
  const quiz = await findManagedQuiz(id, context.actor);
  if (quiz.status === 'archived') {
    throw AppError.conflict('QUIZ_ARCHIVED', 'Restore this quiz before editing it.');
  }
  const { questions, ...settings } = changes;
  quiz.set(settings);
  if (questions) quiz.questions = toStoredQuestions(questions, quiz.questions);
  if (quiz.status === 'published') assertHasQuestions(quiz);
  assertCanDraw(quiz);
  return saveQuiz(quiz, 'quiz.updated', context, { fields: Object.keys(changes) });
}

const ACTIONS = {
  publish: 'quiz.published',
  unpublish: 'quiz.unpublished',
  archive: 'quiz.archived',
  restore: 'quiz.restored',
};

/** Only if students can open the quiz; otherwise publishing its lesson notifies them. */
const notifyPublished = ({ id, title, lesson }) =>
  safely('quiz_published', async () => {
    const visible = await Lesson.findOne({ _id: lesson.id, status: 'published' })
      .select('classIds')
      .lean();
    if (!visible) return;
    const { classIds } = visible;
    await notifyStudents({ classIds, type: 'quiz_published', targetId: id, title });
  });

export async function changeQuizStatus(id, transition, context) {
  const quiz = await findManagedQuiz(id, context.actor);
  const changed = await applyTransition(quiz, transition, {
    noun: 'quiz',
    async assertPublishable() {
      assertHasQuestions(quiz);
      if (await Lesson.exists({ _id: quiz.lessonId, status: 'archived' })) {
        throw AppError.conflict(
          'LESSON_ARCHIVED',
          'Restore the lesson before publishing its quiz.',
        );
      }
    },
  });
  if (!changed) return toStaffQuiz(await quiz.populate(REFERENCES));
  const saved = await saveQuiz(quiz, ACTIONS[transition], context);
  if (transition === 'publish') await notifyPublished(saved);
  return saved;
}
