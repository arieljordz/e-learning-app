import { AppError } from '../../utils/AppError.js';
import { buildPage, toSkip } from '../../utils/pagination.js';
import { findAvailableQuiz } from '../quizzes/quizzes.service.js';
import { toAttemptSummary, toStudentAttempt } from './attempt.dto.js';
import { Attempt } from './attempt.model.js';

const DUPLICATE_KEY = 11000;

/** Close the student's overdue attempts. Runs before every read, so none looks active too long. */
const expireOverdue = (studentId, now) =>
  Attempt.updateMany(
    { studentId, status: 'in_progress', expiresAt: { $lte: now } },
    { status: 'expired' },
  );

const findActive = (studentId, quizId) =>
  Attempt.findOne({ studentId, quizId, status: 'in_progress' }).lean();

/**
 * Start a quiz, or return the attempt already in progress. Starting again
 * therefore never resets the deadline.
 */
export async function startAttempt(quizId, student) {
  const quiz = await findAvailableQuiz(quizId);
  const now = new Date();
  await expireOverdue(student.id, now);

  const active = await findActive(student.id, quiz._id);
  if (active) return { attempt: toStudentAttempt(active, now), created: false };

  const used = await Attempt.countDocuments({ studentId: student.id, quizId: quiz._id });
  if (used >= quiz.maxAttempts) {
    throw AppError.conflict('NO_ATTEMPTS_LEFT', 'You have used all your attempts for this quiz.');
  }

  try {
    const attempt = await Attempt.create({
      studentId: student.id,
      quizId: quiz._id,
      attemptNumber: used + 1,
      startedAt: now,
      expiresAt: new Date(now.getTime() + quiz.durationSeconds * 1000),
      quizSnapshot: {
        title: quiz.title,
        passingScorePercent: quiz.passingScorePercent,
        showAnswersAfterSubmit: quiz.showAnswersAfterSubmit,
      },
      questionSnapshot: quiz.questions.map(({ _id, ...question }) => ({
        ...question,
        questionId: _id,
      })),
    });
    return { attempt: toStudentAttempt(attempt, now), created: true };
  } catch (error) {
    if (error.code !== DUPLICATE_KEY) throw error;
    // A simultaneous request (such as a double click) started it first.
    const winner = await findActive(student.id, quiz._id);
    if (!winner) throw AppError.conflict('ATTEMPT_CONFLICT', 'Please try starting again.');
    return { attempt: toStudentAttempt(winner, now), created: false };
  }
}

/** Someone else's attempt is reported as 404, like one that doesn't exist. */
export async function getAttempt(id, student) {
  const now = new Date();
  await expireOverdue(student.id, now);
  const attempt = await Attempt.findOne({ _id: id, studentId: student.id }).lean();
  if (!attempt) throw AppError.notFound('Attempt not found.');
  return toStudentAttempt(attempt, now);
}

/** The student's own attempts, newest first, without questions. */
export async function listAttempts({ page, limit, quizId, status }, student) {
  await expireOverdue(student.id, new Date());
  const filter = {
    studentId: student.id,
    ...(quizId && { quizId }),
    ...(status && { status }),
  };
  const [attempts, total] = await Promise.all([
    Attempt.find(filter)
      .select('-questionSnapshot')
      .sort({ startedAt: -1, _id: -1 })
      .skip(toSkip({ page, limit }))
      .limit(limit)
      .lean(),
    Attempt.countDocuments(filter),
  ]);
  return buildPage({ items: attempts.map(toAttemptSummary), total, page, limit });
}
