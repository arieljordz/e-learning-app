import { AppError } from '../../utils/AppError.js';
import { visibilityScope } from '../../utils/contentStatus.js';
import { toPersonRef } from '../../utils/dto.js';
import { findBestScores } from '../achievements/bestScores.js';
import { Attempt } from '../attempts/attempt.model.js';
import { answersByQuestion, isAnswered, isCorrectAnswer } from '../attempts/grading.js';
import { Class } from '../classes/class.model.js';
import { Lesson } from '../lessons/lesson.model.js';
import { isEssay, isTextQuestion, Quiz } from '../quizzes/quiz.model.js';
import { normalizeTextAnswer } from '../quizzes/textAnswer.js';
import { User } from '../users/user.model.js';

/** At most this many students per quiz, the most recent ones. */
export const MAX_ANALYZED = 1000;
const TOP_WRONG_ANSWERS = 5;
const RANGES = 5;

const round = (value) => Math.round(value * 100) / 100;
const average = (values) =>
  values.length === 0 ? null : round(values.reduce((sum, value) => sum + value, 0) / values.length);

function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return Math.round(
    sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
  );
}

async function findManagedClass(id, requester) {
  const item = await Class.findOne({ $and: [{ _id: id }, visibilityScope(requester)] }).lean();
  if (!item) throw AppError.notFound('Class not found.');
  return item;
}

/** Ids of each student's first finished attempt, newest first. */
async function findFirstAttempts(filter) {
  const attempts = await Attempt.find({ ...filter, result: { $ne: null } })
    .select('studentId startedAt')
    .sort({ startedAt: 1 })
    .lean();
  const first = new Map();
  for (const attempt of attempts) {
    const studentId = String(attempt.studentId);
    if (!first.has(studentId)) first.set(studentId, attempt._id);
  }
  return [...first.values()].slice(-MAX_ANALYZED);
}

const newQuestionStats = () => ({
  askedAt: null,
  askedCount: 0,
  answeredCount: 0,
  correctCount: 0,
  scores: [],
  optionCounts: new Map(),
  wrongAnswers: new Map(),
});

function addAnswer(stats, question, answer, grade, startedAt) {
  // Show the question as it was asked last, in case it was edited in between.
  if (!stats.askedAt || startedAt >= stats.askedAt)
    Object.assign(stats, { question, askedAt: startedAt });
  stats.askedCount += 1;

  if (!isAnswered(question, answer)) {
    stats.scores.push(0);
    return;
  }
  stats.answeredCount += 1;
  if (isEssay(question)) {
    // Ungraded essays count as answered, but have no score yet.
    if (!grade) return;
    stats.scores.push((grade.points / question.points) * 100);
    if (grade.points === question.points) stats.correctCount += 1;
    return;
  }
  const isCorrect = isCorrectAnswer(question, answer);
  stats.scores.push(isCorrect ? 100 : 0);
  if (isCorrect) stats.correctCount += 1;
  if (!isTextQuestion(question)) {
    const id = answer.selectedOptionId;
    stats.optionCounts.set(id, (stats.optionCounts.get(id) ?? 0) + 1);
  } else if (!isCorrect) {
    const text = normalizeTextAnswer(answer.text);
    stats.wrongAnswers.set(text, (stats.wrongAnswers.get(text) ?? 0) + 1);
  }
}

function toQuestionAnalysis([id, stats]) {
  const { question } = stats;
  return {
    id,
    type: question.type,
    prompt: question.prompt,
    askedCount: stats.askedCount,
    answeredCount: stats.answeredCount,
    correctCount: stats.correctCount,
    // Average share of the question's points; null while essays wait for grades.
    averageScore: average(stats.scores),
    options: isTextQuestion(question)
      ? []
      : question.options.map((option) => ({
          id: option.id,
          text: option.text,
          isCorrect: option.id === question.correctOptionId,
          count: stats.optionCounts.get(option.id) ?? 0,
        })),
    wrongAnswers: [...stats.wrongAnswers]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, TOP_WRONG_ANSWERS)
      .map(([text, count]) => ({ text, count })),
  };
}

/**
 * How well each question of a quiz was answered, hardest first. Uses every
 * student's first attempt: later ones also show what they remember (P-48).
 */
export async function getQuizAnalytics(id, { classId }, requester) {
  const quiz = await Quiz.findOne({ $and: [{ _id: id }, visibilityScope(requester)] })
    .select('title')
    .lean();
  if (!quiz) throw AppError.notFound('Quiz not found.');

  const filter = { quizId: quiz._id };
  if (classId) {
    filter.studentId = { $in: (await findManagedClass(classId, requester)).studentIds };
  }
  const ids = await findFirstAttempts(filter);

  const percentages = [];
  const seconds = [];
  const questions = new Map();
  const attempts = Attempt.find({ _id: { $in: ids } })
    .select(
      'questionSnapshot answers essayGrades result.percentage startedAt submittedAt expiresAt',
    )
    .lean()
    .cursor();
  for await (const attempt of attempts) {
    if (typeof attempt.result.percentage === 'number') percentages.push(attempt.result.percentage);
    seconds.push(((attempt.submittedAt ?? attempt.expiresAt) - attempt.startedAt) / 1000);
    const saved = answersByQuestion(attempt.answers);
    const grades = answersByQuestion(attempt.essayGrades);
    for (const question of attempt.questionSnapshot) {
      const questionId = String(question.questionId);
      if (!questions.has(questionId)) questions.set(questionId, newQuestionStats());
      addAnswer(
        questions.get(questionId),
        question,
        saved.get(questionId),
        grades.get(questionId),
        attempt.startedAt,
      );
    }
  }

  const distribution = Array.from({ length: RANGES }, (_, index) => ({
    from: index * 20,
    to: (index + 1) * 20,
    count: 0,
  }));
  // 100% belongs to the last range.
  for (const percentage of percentages) {
    distribution[Math.min(RANGES - 1, Math.floor(percentage / 20))].count += 1;
  }

  return {
    quiz: { id: String(quiz._id), title: quiz.title },
    studentCount: ids.length,
    scoredCount: percentages.length,
    averagePercentage: average(percentages),
    medianPercentage: median(percentages),
    medianSeconds: median(seconds),
    distribution,
    questions: [...questions]
      .map(toQuestionAnalysis)
      .sort((a, b) => (a.averageScore ?? 101) - (b.averageScore ?? 101)),
  };
}

/** Why a teacher may want to look at a student, or null. */
function attentionReason({ takenCount, passedCount }, quizCount) {
  if (quizCount > 0 && takenCount === 0) return 'not_started';
  return passedCount < takenCount / 2 ? 'low_scores' : null;
}

function summarize(scores) {
  return {
    takenCount: scores.length,
    passedCount: scores.filter(({ passed }) => passed).length,
    averagePercentage: average(scores.map(({ percentage }) => percentage)),
  };
}

function groupBy(rows, key) {
  const groups = new Map();
  for (const row of rows) {
    const id = String(row[key]);
    if (groups.has(id)) groups.get(id).push(row);
    else groups.set(id, [row]);
  }
  return groups;
}

/** Best scores of a class in the published quizzes it can open, by student and by quiz. */
export async function getClassAnalytics(id, requester) {
  const item = await findManagedClass(id, requester);
  const lessonIds = await Lesson.distinct('_id', {
    teacherId: item.teacherId,
    status: 'published',
    $or: [{ 'classIds.0': { $exists: false } }, { classIds: item._id }],
  });
  const [quizzes, students] = await Promise.all([
    Quiz.find({ lessonId: { $in: lessonIds }, status: 'published' })
      .select('title')
      .sort({ title: 1, _id: 1 })
      .lean(),
    User.find({ _id: { $in: item.studentIds }, isActive: true })
      .select('firstName lastName')
      .sort({ lastName: 1, firstName: 1 })
      .collation({ locale: 'en', strength: 2 })
      .lean(),
  ]);
  const filter = {
    studentId: { $in: students.map(({ _id }) => _id) },
    quizId: { $in: quizzes.map(({ _id }) => _id) },
  };
  const [scores, activity] = await Promise.all([
    findBestScores(filter),
    Attempt.aggregate([
      { $match: filter },
      { $group: { _id: '$studentId', at: { $max: '$startedAt' } } },
    ]),
  ]);
  const byStudent = groupBy(scores, 'studentId');
  const byQuiz = groupBy(scores, 'quizId');
  const lastActivity = new Map(activity.map(({ _id, at }) => [String(_id), at]));

  return {
    class: { id: String(item._id), name: item.name, section: item.section },
    quizCount: quizzes.length,
    averagePercentage: average(scores.map(({ percentage }) => percentage)),
    students: students.map((student) => {
      const summary = summarize(byStudent.get(String(student._id)) ?? []);
      return {
        ...toPersonRef(student),
        ...summary,
        lastActivityAt: lastActivity.get(String(student._id)) ?? null,
        attention: attentionReason(summary, quizzes.length),
      };
    }),
    quizzes: quizzes.map(({ _id, title }) => ({
      id: String(_id),
      title,
      ...summarize(byQuiz.get(String(_id)) ?? []),
    })),
  };
}
