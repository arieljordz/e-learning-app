/**
 * Grade saved answers against the attempt's own question snapshot (P-14).
 * Unanswered questions earn nothing. `passed` uses the rounded percentage, so
 * it always agrees with the number shown.
 */
export function gradeAttempt({ questionSnapshot, answers = [], quizSnapshot }) {
  const selected = new Map(
    answers.map((answer) => [String(answer.questionId), answer.selectedOptionId]),
  );
  let earnedPoints = 0;
  let totalPoints = 0;
  let correctCount = 0;
  let answeredCount = 0;

  for (const question of questionSnapshot) {
    totalPoints += question.points;
    const answer = selected.get(String(question.questionId));
    if (answer === undefined) continue;
    answeredCount += 1;
    if (answer === question.correctOptionId) {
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
