export const toAttemptSummary = (attempt) => ({
  id: String(attempt._id),
  quiz: { id: String(attempt.quizId), title: attempt.quizSnapshot.title },
  attemptNumber: attempt.attemptNumber,
  status: attempt.status,
  startedAt: attempt.startedAt,
  expiresAt: attempt.expiresAt,
  submittedAt: attempt.submittedAt,
});

/**
 * An attempt for the student taking it. Fields are picked one by one so the
 * answer key in the snapshot can't slip through. Questions are included only
 * while the attempt is active.
 */
export const toStudentAttempt = (attempt, now) => ({
  ...toAttemptSummary(attempt),
  // Lets the client work out the time left even if its own clock is wrong.
  serverTime: now,
  questions:
    attempt.status === 'in_progress'
      ? attempt.questionSnapshot.map((question) => ({
          id: String(question.questionId),
          type: question.type,
          prompt: question.prompt,
          options: question.options.map(({ id, text }) => ({ id, text })),
          points: question.points,
        }))
      : [],
});
