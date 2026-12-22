import { hasCertificate } from './attemptNotices.js';

export const toSavedAnswers = (answers = []) =>
  answers.map(({ questionId, selectedOptionId, text, clientSeq }) => ({
    questionId: String(questionId),
    ...(typeof text === 'string' ? { text } : { selectedOptionId }),
    clientSeq,
  }));

export const toAttemptSummary = (attempt) => ({
  id: String(attempt._id),
  quiz: { id: String(attempt.quizId), title: attempt.quizSnapshot.title },
  attemptNumber: attempt.attemptNumber,
  status: attempt.status,
  startedAt: attempt.startedAt,
  expiresAt: attempt.expiresAt,
  submittedAt: attempt.submittedAt,
  // Totals only; which answers were right is not included.
  result: attempt.result && {
    earnedPoints: attempt.result.earnedPoints,
    totalPoints: attempt.result.totalPoints,
    percentage: attempt.result.percentage,
    passed: attempt.result.passed,
    // Missing on results older than essays.
    needsGrading: attempt.result.needsGrading ?? false,
    correctCount: attempt.result.correctCount,
    answeredCount: attempt.result.answeredCount,
    questionCount: attempt.result.questionCount,
  },
  hasCertificate: hasCertificate(attempt),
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
  answers: attempt.status === 'in_progress' ? toSavedAnswers(attempt.answers) : [],
});
