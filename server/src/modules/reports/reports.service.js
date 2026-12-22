import { AppError } from '../../utils/AppError.js';
import { buildPage, toSkip } from '../../utils/pagination.js';
import { escapeRegex } from '../../utils/validators.js';
import { Attempt } from '../attempts/attempt.model.js';
import { finalizeIfOverdue } from '../attempts/finalize.js';
import { Quiz } from '../quizzes/quiz.model.js';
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
export async function listResults({ page, limit, quizId, studentId, passed, q }, requester) {
  const conditions = [{ result: { $ne: null } }];
  if (requester.role !== 'admin') {
    conditions.push({ quizId: { $in: await Quiz.distinct('_id', quizScope(requester)) } });
  }
  if (quizId) conditions.push({ quizId });
  if (studentId) conditions.push({ studentId });
  if (passed !== undefined) conditions.push({ 'result.passed': passed });
  if (q) conditions.push({ studentId: { $in: await findStudentIds(q) } });
  const filter = { $and: conditions };

  const [attempts, total] = await Promise.all([
    Attempt.find(filter)
      .select('-questionSnapshot -answers')
      .sort({ startedAt: -1, _id: -1 })
      .skip(toSkip({ page, limit }))
      .limit(limit)
      .populate(STUDENT)
      .lean(),
    Attempt.countDocuments(filter),
  ]);
  return buildPage({ items: attempts.map(toTeacherResult), total, page, limit });
}

/** Participation and scores of one quiz. Scores cover every finished attempt. */
export async function getQuizSummary(id, requester) {
  const quiz = await Quiz.findOne({ $and: [{ _id: id }, quizScope(requester)] })
    .select('title')
    .lean();
  if (!quiz) throw AppError.notFound('Quiz not found.');

  // Missing and null results both sort below any object, so this means "graded".
  const graded = { $gt: ['$result', null] };
  const [totals] = await Attempt.aggregate([
    { $match: { quizId: quiz._id } },
    {
      $group: {
        _id: '$studentId',
        finished: { $sum: { $cond: [graded, 1, 0] } },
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
        inProgressCount: { $sum: '$inProgress' },
        percentages: { $sum: '$percentages' },
        highest: { $max: '$highest' },
        lowest: { $min: '$lowest' },
      },
    },
  ]);

  const finishedCount = totals?.finishedCount ?? 0;
  return {
    quiz: { id: String(quiz._id), title: quiz.title },
    studentCount: totals?.studentCount ?? 0,
    passedStudentCount: totals?.passedStudentCount ?? 0,
    finishedCount,
    inProgressCount: totals?.inProgressCount ?? 0,
    // Null rather than 0 when there is nothing to average.
    averagePercentage:
      finishedCount === 0 ? null : Math.round((totals.percentages / finishedCount) * 100) / 100,
    highestPercentage: totals?.highest ?? null,
    lowestPercentage: totals?.lowest ?? null,
  };
}

/**
 * One finished attempt: for the student who took it, the quiz's teacher, or an
 * admin. Anyone else gets 404. Students see the answer key only if the quiz
 * allowed it when they started (P-10).
 */
export async function getAttemptResult(id, requester) {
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
  return toAttemptResult(await Attempt.populate(attempt, STUDENT), {
    withReview: !isStudent || attempt.quizSnapshot.showAnswersAfterSubmit,
  });
}
