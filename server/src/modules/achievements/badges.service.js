import { Attempt } from '../attempts/attempt.model.js';
import { evaluateBadges } from './badges.js';

/** A student's attempts with a final score, with only what badges and points need. */
export const findScoredAttempts = (studentId) =>
  Attempt.find({ studentId, 'result.percentage': { $type: 'number' } })
    .select('quizId result.percentage result.passed gradedAt submittedAt expiresAt')
    .lean();

/** Names of the badges a student has because of this attempt. */
export async function findNewBadges({ _id, studentId }) {
  const attempts = await findScoredAttempts(studentId);
  const before = evaluateBadges(attempts.filter((attempt) => !attempt._id.equals(_id)));
  return evaluateBadges(attempts)
    .filter(({ earnedAt }, index) => earnedAt && !before[index].earnedAt)
    .map(({ name }) => name);
}
