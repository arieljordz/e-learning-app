import { toPersonRef } from '../../utils/dto.js';
import { toAttemptSummary } from '../attempts/attempt.dto.js';
import { answersByQuestion, isAnswered, isCorrectAnswer } from '../attempts/grading.js';
import { toAnswerKey } from '../quizzes/quiz.dto.js';
import { isEssay, isTextQuestion } from '../quizzes/quiz.model.js';

/** `studentId` must be populated. */
export const toTeacherResult = (attempt) => ({
  ...toAttemptSummary(attempt),
  student: toPersonRef(attempt.studentId),
});

/** `earnedPoints` is null while the answer waits for a grade. */
function toEssayReview(question, answer, grade) {
  return {
    id: String(question.questionId),
    type: question.type,
    prompt: question.prompt,
    points: question.points,
    earnedPoints: isAnswered(question, answer) ? (grade?.points ?? null) : 0,
    text: answer?.text ?? '',
    comment: grade?.comment ?? '',
  };
}

function toReview({ questionSnapshot, answers, essayGrades }) {
  const saved = answersByQuestion(answers);
  const grades = answersByQuestion(essayGrades);
  return questionSnapshot.map((question) => {
    const id = String(question.questionId);
    const answer = saved.get(id);
    if (isEssay(question)) {
      return {
        ...toEssayReview(question, answer, grades.get(id)),
        explanation: question.explanation ?? '',
      };
    }
    const isCorrect = isCorrectAnswer(question, answer);
    return {
      id,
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

/** A student's own essays with grades and comments, but no explanation. */
function toOwnEssays({ questionSnapshot, answers, essayGrades }) {
  const saved = answersByQuestion(answers);
  const grades = answersByQuestion(essayGrades);
  return questionSnapshot.filter(isEssay).map((question) => {
    const id = String(question.questionId);
    return toEssayReview(question, saved.get(id), grades.get(id));
  });
}

/**
 * Contains the answer key when `withReview`; only for finished attempts. Without
 * it, `essays` still lets students read their teacher's comments.
 */
export const toAttemptResult = (attempt, { withReview }) => ({
  ...toTeacherResult(attempt),
  review: withReview ? toReview(attempt) : null,
  essays: withReview ? [] : toOwnEssays(attempt),
});
