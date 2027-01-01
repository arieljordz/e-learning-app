import { assertChangesAllowed, getActiveLock } from '../backup/maintenance.js';
import { Attempt } from './attempt.model.js';
import { notifyFinished } from './attemptNotices.js';
import { gradeAttempt } from './grading.js';

/** Submits sent right at the deadline may arrive this much later (P-12). */
export const SUBMIT_GRACE_MS = 2_000;

/** Attempts whose deadline is before this moment can be closed as expired. */
const overdueBefore = () => new Date(Date.now() - SUBMIT_GRACE_MS);

/**
 * Grade and close an attempt exactly once. The update applies only if the
 * attempt has no result yet and no answer was saved since it was read (__v), so
 * a simultaneous save is graded and a simultaneous finalize changes nothing.
 * Refused while a backup is restored, because reading an attempt can lead here too.
 * @returns the finalized attempt, whoever finalized it
 */
export async function finalizeAttempt(id, status) {
  await assertChangesAllowed();
  for (;;) {
    const attempt = await Attempt.findById(id).lean();
    if (attempt.result) return attempt;
    const updated = await Attempt.findOneAndUpdate(
      { _id: id, result: null, __v: attempt.__v },
      {
        $set: {
          status,
          submittedAt: status === 'submitted' ? new Date() : null,
          result: gradeAttempt(attempt),
        },
        $inc: { __v: 1 },
      },
      { returnDocument: 'after' },
    ).lean();
    if (updated) {
      // Reached once per attempt, so nobody is notified twice.
      await notifyFinished(updated);
      return updated;
    }
  }
}

/** Grade an attempt that was read past its deadline; return any other unchanged. */
export async function finalizeIfOverdue(attempt) {
  if (attempt.result || attempt.expiresAt > overdueBefore()) return attempt;
  return finalizeAttempt(attempt._id, 'expired');
}

/** Close one student's overdue attempts. Runs before each of their requests. */
export async function finalizeOverdueFor(studentId) {
  // By result rather than status, to also grade attempts expired before grading existed.
  const overdue = await Attempt.find({
    studentId,
    result: null,
    expiresAt: { $lte: overdueBefore() },
  })
    .select('_id')
    .lean();
  if (overdue.length === 0 || (await getActiveLock())) return;
  await Promise.all(overdue.map(({ _id }) => finalizeAttempt(_id, 'expired')));
}

/** Close a batch of overdue attempts from any student. Returns how many. */
export async function sweepOverdue(batchSize = 100) {
  if (await getActiveLock()) return 0;
  const overdue = await Attempt.find({
    status: 'in_progress',
    expiresAt: { $lte: overdueBefore() },
  })
    .sort({ expiresAt: 1 })
    .limit(batchSize)
    .select('_id')
    .lean();
  for (const { _id } of overdue) await finalizeAttempt(_id, 'expired');
  return overdue.length;
}
