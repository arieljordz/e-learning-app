import { AppError } from '../../utils/AppError.js';
import { visibilityScope } from '../../utils/contentStatus.js';
import { recordAudit } from '../audit/audit.service.js';
import { notifyUser } from '../notifications/notifications.service.js';
import { Quiz } from '../quizzes/quiz.model.js';
import { Attempt } from './attempt.model.js';
import { AttemptAllowance } from './attemptAllowance.model.js';

export async function getExtraAttempts(quizId, studentId) {
  const allowance = await AttemptAllowance.findOne({ quizId, studentId }).lean();
  return allowance?.extraAttempts ?? 0;
}

/**
 * Load a quiz the staff member manages and how often the student has taken it.
 * Someone who never took it is reported as 404, so this can't be used to find
 * out which accounts exist.
 */
async function loadUsage({ quizId, studentId }, actor) {
  const quiz = await Quiz.findOne({ $and: [{ _id: quizId }, visibilityScope(actor)] })
    .select('title maxAttempts')
    .lean();
  if (!quiz) throw AppError.notFound('Quiz not found.');
  const used = await Attempt.countDocuments({ quizId, studentId });
  if (used === 0) throw AppError.notFound('This student has not taken the quiz.');
  return { quiz, used };
}

const toAttemptLimit = ({ quiz, used }, extraAttempts) => ({
  maxAttempts: quiz.maxAttempts,
  extraAttempts,
  used,
  // The limit may have been lowered after the student started.
  left: Math.max(0, quiz.maxAttempts + extraAttempts - used),
});

export async function getAttemptLimit(ids, actor) {
  const usage = await loadUsage(ids, actor);
  return toAttemptLimit(usage, await getExtraAttempts(ids.quizId, ids.studentId));
}

/** Sets the total rather than adding to it, so repeating a request is harmless. */
export async function setExtraAttempts(ids, extraAttempts, { actor, ip }) {
  const usage = await loadUsage(ids, actor);
  const { quizId, studentId } = ids;
  const before = await AttemptAllowance.findOneAndUpdate(
    { quizId, studentId },
    { $set: { extraAttempts } },
    { upsert: true, returnDocument: 'before', runValidators: true },
  ).lean();
  const previous = before?.extraAttempts ?? 0;
  if (previous !== extraAttempts) {
    await recordAudit({
      actorId: actor.id,
      action: 'quiz.extra_attempts_set',
      targetType: 'quiz',
      targetId: usage.quiz._id,
      metadata: { title: usage.quiz.title, studentId, extraAttempts, previous },
      ip,
    });
  }
  if (extraAttempts > previous) {
    await notifyUser({
      userId: studentId,
      type: 'extra_attempts',
      targetId: usage.quiz._id,
      title: usage.quiz.title,
    });
  }
  return toAttemptLimit(usage, extraAttempts);
}
