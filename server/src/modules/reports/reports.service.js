import { AppError } from '../../utils/AppError.js';
import { buildPage, toSkip } from '../../utils/pagination.js';
import { escapeRegex } from '../../utils/validators.js';
import { Attempt } from '../attempts/attempt.model.js';
import { gradeAttempt, isAnswered, answersByQuestion } from '../attempts/grading.js';
import { notifyGraded } from '../attempts/attemptNotices.js';
import { finalizeIfOverdue } from '../attempts/finalize.js';
import { recordAudit } from '../audit/audit.service.js';
import { isEssay, Quiz } from '../quizzes/quiz.model.js';
import { User } from '../users/user.model.js';
import { toAttemptResult, toTeacherResult } from './reports.dto.js';

const STUDENT = { path: 'studentId', select: 'firstName lastName' };

/** Quizzes whose results a teacher or admin may see (P-04), in any status. */
const quizScope = ({ id, role }) => (role === 'admin' ? {} : { teacherId: id });

/** Students whose first or last name contains every word. */
function findStudentIds(name) {
  const words = name.split(/\s+/).map((word) => new RegExp(escapeRegex(word), 'i'));
  return User.distinct('_id', {
    $and: words.map((word) => ({ $or: [{ firstName: word }, { lastName: word }] })),
  });
}

/** Finished attempts on the requester's quizzes, newest first. */
export async function listResults(query, requester) {
  const { page, limit, quizId, studentId, passed, needsGrading, q } = query;
  const conditions = [{ result: { $ne: null } }];
  if (requester.role !== 'admin') {
    conditions.push({ quizId: { $in: await Quiz.distinct('_id', quizScope(requester)) } });
  }
  if (quizId) conditions.push({ quizId });
  if (studentId) conditions.push({ studentId });
  if (passed !== undefined) conditions.push({ 'result.passed': passed });
  if (needsGrading !== undefined) {
    // Older results don't have the field.
    conditions.push({ 'result.needsGrading': needsGrading ? true : { $ne: true } });
  }
  if (q) conditions.push({ studentId: { $in: await findStudentIds(q) } });
  const filter = { $and: conditions };

  const [attempts, total] = await Promise.all([
    Attempt.find(filter)
      .select('-questionSnapshot -answers -essayGrades')
      .sort({ startedAt: -1, _id: -1 })
      .skip(toSkip({ page, limit }))
      .limit(limit)
      .populate(STUDENT)
      .lean(),
    Attempt.countDocuments(filter),
  ]);
  return buildPage({ items: attempts.map(toTeacherResult), total, page, limit });
}

/**
 * Participation and scores of one quiz. Scores cover every finished attempt
 * except those with essays still to grade.
 */
export async function getQuizSummary(id, requester) {
  const quiz = await Quiz.findOne({ $and: [{ _id: id }, quizScope(requester)] })
    .select('title')
    .lean();
  if (!quiz) throw AppError.notFound('Quiz not found.');

  // Missing and null both sort below any object or number.
  const finished = { $gt: ['$result', null] };
  const scored = { $gt: ['$result.percentage', null] };
  const [totals] = await Attempt.aggregate([
    { $match: { quizId: quiz._id } },
    {
      $group: {
        _id: '$studentId',
        finished: { $sum: { $cond: [finished, 1, 0] } },
        scored: { $sum: { $cond: [scored, 1, 0] } },
        inProgress: { $sum: { $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0] } },
        percentages: { $sum: '$result.percentage' },
        highest: { $max: '$result.percentage' },
        lowest: { $min: '$result.percentage' },
        passed: { $max: { $cond: [{ $eq: ['$result.passed', true] }, 1, 0] } },
      },
    },
    {
      $group: {
        _id: null,
        studentCount: { $sum: { $cond: [{ $gt: ['$finished', 0] }, 1, 0] } },
        passedStudentCount: { $sum: '$passed' },
        finishedCount: { $sum: '$finished' },
        scoredCount: { $sum: '$scored' },
        inProgressCount: { $sum: '$inProgress' },
        percentages: { $sum: '$percentages' },
        highest: { $max: '$highest' },
        lowest: { $min: '$lowest' },
      },
    },
  ]);

  const finishedCount = totals?.finishedCount ?? 0;
  const scoredCount = totals?.scoredCount ?? 0;
  return {
    quiz: { id: String(quiz._id), title: quiz.title },
    studentCount: totals?.studentCount ?? 0,
    passedStudentCount: totals?.passedStudentCount ?? 0,
    finishedCount,
    needsGradingCount: finishedCount - scoredCount,
    inProgressCount: totals?.inProgressCount ?? 0,
    // Null rather than 0 when there is nothing to average.
    averagePercentage:
      scoredCount === 0 ? null : Math.round((totals.percentages / scoredCount) * 100) / 100,
    highestPercentage: totals?.highest ?? null,
    lowestPercentage: totals?.lowest ?? null,
  };
}

/**
 * Load a finished attempt for the student who took it, the quiz's teacher, or an
 * admin. Anyone else gets 404.
 */
async function loadFinishedAttempt(id, requester) {
  const isStudent = requester.role === 'student';
  const scope = isStudent ? { _id: id, studentId: requester.id } : { _id: id };
  const found = await Attempt.findOne(scope).lean();
  const allowed =
    found &&
    (isStudent || (await Quiz.exists({ $and: [{ _id: found.quizId }, quizScope(requester)] })));
  if (!allowed) throw AppError.notFound('Result not found.');

  const attempt = await finalizeIfOverdue(found);
  if (!attempt.result) {
    throw AppError.conflict('ATTEMPT_IN_PROGRESS', 'This attempt is still in progress.');
  }
  return attempt;
}

/** Students see the answer key only if the quiz allowed it when they started (P-10). */
export async function getAttemptResult(id, requester) {
  const attempt = await loadFinishedAttempt(id, requester);
  return toAttemptResult(await Attempt.populate(attempt, STUDENT), {
    withReview: requester.role !== 'student' || attempt.quizSnapshot.showAnswersAfterSubmit,
  });
}

const alreadyGraded = () =>
  AppError.conflict('ALREADY_GRADED', 'This attempt has no essays left to grade.');

/** Every written essay needs exactly one grade, within its points. */
function assertCompleteGrades(grades, { questionSnapshot, answers }) {
  const saved = answersByQuestion(answers);
  const essays = new Map(
    questionSnapshot
      .filter((question) => isEssay(question))
      .map((question) => [String(question.questionId), question])
      .filter(([id, question]) => isAnswered(question, saved.get(id))),
  );
  const details = grades.flatMap(({ questionId, points }, index) => {
    const essay = essays.get(questionId);
    if (!essay) return { path: `grades.${index}.questionId`, message: 'Not an essay to grade.' };
    return points > essay.points
      ? { path: `grades.${index}.points`, message: `At most ${essay.points}.` }
      : [];
  });
  if (new Set(grades.map(({ questionId }) => questionId)).size !== essays.size) {
    details.push({ path: 'grades', message: 'Grade every essay.' });
  }
  if (details.length > 0) {
    throw new AppError('Please check the submitted fields.', {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      details,
    });
  }
}

/** Grade all essays of an attempt at once. This completes the result for good (P-42). */
export async function gradeEssays(id, essayGrades, { actor, ip }) {
  const attempt = await loadFinishedAttempt(id, actor);
  if (!attempt.result.needsGrading) throw alreadyGraded();
  assertCompleteGrades(essayGrades, attempt);

  const result = gradeAttempt({ ...attempt, essayGrades });
  const graded = await Attempt.findOneAndUpdate(
    // Only the first of two simultaneous requests matches.
    { _id: attempt._id, 'result.needsGrading': true },
    { $set: { essayGrades, result, gradedBy: actor.id, gradedAt: new Date() }, $inc: { __v: 1 } },
    { returnDocument: 'after' },
  ).lean();
  if (!graded) throw alreadyGraded();

  await recordAudit({
    actorId: actor.id,
    action: 'attempt.graded',
    targetType: 'attempt',
    targetId: graded._id,
    metadata: {
      title: graded.quizSnapshot.title,
      studentId: String(graded.studentId),
      earnedPoints: result.earnedPoints,
      totalPoints: result.totalPoints,
    },
    ip,
  });
  await notifyGraded(graded);
  return toAttemptResult(await Attempt.populate(graded, STUDENT), { withReview: true });
}
