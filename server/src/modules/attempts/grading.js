import { isTextQuestion } from '../quizzes/quiz.model.js';
import { normalizeTextAnswer } from '../quizzes/textAnswer.js';

/** A cleared text field counts as unanswered. */
const isAnswered = (question, answer) =>
  Boolean(answer) && (!isTextQuestion(question) || normalizeTextAnswer(answer.text) !== '');

export function isCorrectAnswer(question, answer) {
  if (!isAnswered(question, answer)) return false;
  if (!isTextQuestion(question)) return answer.selectedOptionId === question.correctOptionId;
  const text = normalizeTextAnswer(answer.text);
  return question.acceptedAnswers.some((accepted) => normalizeTextAnswer(accepted) === text);
}

/** Saved answers by question id. */
export const answersByQuestion = (answers = []) =>
  new Map(answers.map((answer) => [String(answer.questionId), answer]));

/**
 * Grade saved answers against the attempt's own question snapshot (P-14).
 * Unanswered questions earn nothing. `passed` uses the rounded percentage, so
 * it always agrees with the number shown.
 */
export function gradeAttempt({ questionSnapshot, answers, quizSnapshot }) {
  const saved = answersByQuestion(answers);
  let earnedPoints = 0;
  let totalPoints = 0;
  let correctCount = 0;
  let answeredCount = 0;

  for (const question of questionSnapshot) {
    totalPoints += question.points;
    const answer = saved.get(String(question.questionId));
    if (!isAnswered(question, answer)) continue;
    answeredCount += 1;
    if (isCorrectAnswer(question, answer)) {
      correctCount += 1;
      earnedPoints += question.points;
    }
  }

  // Published quizzes always have points; this only guards against dividing by zero.
  const percentage =
    totalPoints === 0 ? 0 : Math.round((earnedPoints / totalPoints) * 10_000) / 100;
  return {
    earnedPoints,
    totalPoints,
    percentage,
    passed: totalPoints > 0 && percentage >= quizSnapshot.passingScorePercent,
    correctCount,
    answeredCount,
    questionCount: questionSnapshot.length,
  };
}
