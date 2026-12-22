import { isEssay, isTextQuestion } from '../quizzes/quiz.model.js';
import { normalizeTextAnswer } from '../quizzes/textAnswer.js';

/** A cleared text field counts as unanswered. */
export const isAnswered = (question, answer) =>
  Boolean(answer) && (!isTextQuestion(question) || normalizeTextAnswer(answer.text) !== '');

/** For questions with an answer key, so not for essays. */
export function isCorrectAnswer(question, answer) {
  if (!isAnswered(question, answer)) return false;
  if (!isTextQuestion(question)) return answer.selectedOptionId === question.correctOptionId;
  const text = normalizeTextAnswer(answer.text);
  return question.acceptedAnswers.some((accepted) => normalizeTextAnswer(accepted) === text);
}

/** Saved answers, or grades of essays, by question id. */
export const answersByQuestion = (answers = []) =>
  new Map(answers.map((answer) => [String(answer.questionId), answer]));

/**
 * Grade saved answers against the attempt's own question snapshot (P-14).
 * Unanswered questions earn nothing. Essays earn the points in `essayGrades`;
 * while an answered one has no grade yet, the points are what was earned so far
 * and there is no percentage or outcome. An essay counts as correct with full
 * points. `passed` uses the rounded percentage, so
 * it always agrees with the number shown.
 */
export function gradeAttempt({ questionSnapshot, answers, quizSnapshot, essayGrades }) {
  const saved = answersByQuestion(answers);
  const grades = answersByQuestion(essayGrades);
  let needsGrading = false;
  let earnedPoints = 0;
  let totalPoints = 0;
  let correctCount = 0;
  let answeredCount = 0;

  for (const question of questionSnapshot) {
    totalPoints += question.points;
    const answer = saved.get(String(question.questionId));
    if (!isAnswered(question, answer)) continue;
    answeredCount += 1;
    let earned;
    if (isEssay(question)) {
      const grade = grades.get(String(question.questionId));
      if (!grade) needsGrading = true;
      earned = grade?.points ?? 0;
    } else {
      earned = isCorrectAnswer(question, answer) ? question.points : 0;
    }
    earnedPoints += earned;
    if (earned === question.points) correctCount += 1;
  }

  // Published quizzes always have points; this only guards against dividing by zero.
  const percentage =
    totalPoints === 0 ? 0 : Math.round((earnedPoints / totalPoints) * 10_000) / 100;
  return {
    earnedPoints,
    totalPoints,
    percentage: needsGrading ? null : percentage,
    passed: needsGrading ? null : totalPoints > 0 && percentage >= quizSnapshot.passingScorePercent,
    needsGrading,
    correctCount,
    answeredCount,
    questionCount: questionSnapshot.length,
  };
}
