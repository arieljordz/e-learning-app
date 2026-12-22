import { toPersonRef } from '../../utils/dto.js';
import { toAttemptSummary } from '../attempts/attempt.dto.js';

/** `studentId` must be populated. */
export const toTeacherResult = (attempt) => ({
  ...toAttemptSummary(attempt),
  student: toPersonRef(attempt.studentId),
});

function toReview({ questionSnapshot, answers = [] }) {
  const selected = new Map(
    answers.map((answer) => [String(answer.questionId), answer.selectedOptionId]),
  );
  return questionSnapshot.map((question) => {
    const selectedOptionId = selected.get(String(question.questionId)) ?? null;
    const isCorrect = selectedOptionId === question.correctOptionId;
    return {
      id: String(question.questionId),
      type: question.type,
      prompt: question.prompt,
      options: question.options.map(({ id, text }) => ({ id, text })),
      points: question.points,
      earnedPoints: isCorrect ? question.points : 0,
      selectedOptionId,
      correctOptionId: question.correctOptionId,
      isCorrect,
      explanation: question.explanation ?? '',
    };
  });
}

/** Contains the answer key when `withReview`; only for finished attempts. */
export const toAttemptResult = (attempt, { withReview }) => ({
  ...toTeacherResult(attempt),
  review: withReview ? toReview(attempt) : null,
});
