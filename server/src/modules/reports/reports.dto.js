import { toPersonRef } from '../../utils/dto.js';
import { toAttemptSummary } from '../attempts/attempt.dto.js';
import { answersByQuestion, isCorrectAnswer } from '../attempts/grading.js';
import { toAnswerKey } from '../quizzes/quiz.dto.js';
import { isTextQuestion } from '../quizzes/quiz.model.js';

/** `studentId` must be populated. */
export const toTeacherResult = (attempt) => ({
  ...toAttemptSummary(attempt),
  student: toPersonRef(attempt.studentId),
});

function toReview({ questionSnapshot, answers }) {
  const saved = answersByQuestion(answers);
  return questionSnapshot.map((question) => {
    const answer = saved.get(String(question.questionId));
    const isCorrect = isCorrectAnswer(question, answer);
    return {
      id: String(question.questionId),
      type: question.type,
      prompt: question.prompt,
      options: question.options.map(({ id, text }) => ({ id, text })),
      points: question.points,
      earnedPoints: isCorrect ? question.points : 0,
      ...(isTextQuestion(question)
        ? { text: answer?.text ?? '' }
        : { selectedOptionId: answer?.selectedOptionId ?? null }),
      ...toAnswerKey(question),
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
