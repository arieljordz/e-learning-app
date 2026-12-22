import { toPersonRef } from '../../utils/dto.js';

const sumPoints = (questions) => questions.reduce((total, { points }) => total + points, 0);

/**
 * What students see before starting: the facts needed to decide to begin.
 * Questions are deliberately absent. They are timed content and are delivered
 * only with an attempt, never with their answers.
 */
export const toStudentQuiz = (quiz) => ({
  id: String(quiz._id),
  title: quiz.title,
  instructions: quiz.instructions,
  durationSeconds: quiz.durationSeconds,
  passingScorePercent: quiz.passingScorePercent,
  maxAttempts: quiz.maxAttempts,
  showAnswersAfterSubmit: quiz.showAnswersAfterSubmit,
  questionCount: quiz.questions.length,
  totalPoints: sumPoints(quiz.questions),
  lesson: { id: String(quiz.lessonId._id), title: quiz.lessonId.title },
});

export const toStaffQuizSummary = (quiz) => ({
  ...toStudentQuiz(quiz),
  lesson: {
    id: String(quiz.lessonId._id),
    title: quiz.lessonId.title,
    status: quiz.lessonId.status,
  },
  teacher: toPersonRef(quiz.teacherId),
  status: quiz.status,
  publishedAt: quiz.publishedAt,
  createdAt: quiz.createdAt,
  updatedAt: quiz.updatedAt,
});

/** Includes the answer key: only for the owner and admins. */
export const toStaffQuiz = (quiz) => ({
  ...toStaffQuizSummary(quiz),
  questions: quiz.questions.map((question) => ({
    id: String(question._id),
    type: question.type,
    prompt: question.prompt,
    options: question.options.map(({ id, text }) => ({ id, text })),
    correctOptionId: question.correctOptionId,
    points: question.points,
    explanation: question.explanation,
  })),
});
