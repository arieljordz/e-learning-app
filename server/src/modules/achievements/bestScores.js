import { Attempt } from '../attempts/attempt.model.js';

/**
 * Every student's best final score on every quiz they finished. Attempts still
 * waiting for a grade don't count.
 * @param {object} filter attempts to look at, by `studentId` and/or `quizId`.
 *   Ids must be ObjectIds: aggregations don't convert strings.
 * @returns {Promise<{ studentId: unknown, quizId: unknown, percentage: number, passed: boolean }[]>}
 */
export const findBestScores = (filter) =>
  Attempt.aggregate([
    { $match: { ...filter, 'result.percentage': { $type: 'number' } } },
    {
      $group: {
        _id: { studentId: '$studentId', quizId: '$quizId' },
        percentage: { $max: '$result.percentage' },
        passed: { $max: '$result.passed' },
      },
    },
    {
      $project: {
        _id: 0,
        studentId: '$_id.studentId',
        quizId: '$_id.quizId',
        percentage: 1,
        passed: 1,
      },
    },
  ]);

/** Up to 100 points per quiz, for the best attempt, so repeating a quiz adds nothing (P-46). */
export const toPoints = (percentage) => Math.round(percentage);

/** Total points per student id. */
export function sumPoints(scores) {
  const totals = new Map();
  for (const { studentId, percentage } of scores) {
    const id = String(studentId);
    totals.set(id, (totals.get(id) ?? 0) + toPoints(percentage));
  }
  return totals;
}
