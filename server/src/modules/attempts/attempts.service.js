import { AppError } from '../../utils/AppError.js';
import { toPersonRef } from '../../utils/dto.js';
import { buildPage, toSkip } from '../../utils/pagination.js';
import { shuffle } from '../../utils/shuffle.js';
import { isEssay, isTextQuestion } from '../quizzes/quiz.model.js';
import { MAX_ANSWER_LENGTH, MAX_ESSAY_LENGTH } from '../quizzes/textAnswer.js';
import { findAvailableQuiz } from '../quizzes/quizzes.service.js';
import { getExtraAttempts } from './allowances.service.js';
import { toAttemptSummary, toSavedAnswers, toStudentAttempt } from './attempt.dto.js';
import { Attempt } from './attempt.model.js';
import { finalizeAttempt, finalizeOverdueFor, SUBMIT_GRACE_MS } from './finalize.js';

const DUPLICATE_KEY = 11000;

const notFound = () => AppError.notFound('Attempt not found.');
const closed = () => AppError.conflict('ATTEMPT_CLOSED', 'This attempt has ended.');

const findActive = (studentId, quizId) =>
  Attempt.findOne({ studentId, quizId, status: 'in_progress' }).lean();

/** A random selection in the quiz's own order, or every question. */
function drawQuestions({ questions, questionsPerAttempt }) {
  if (!questionsPerAttempt) return questions;
  const drawn = new Set(shuffle(questions).slice(0, questionsPerAttempt));
  return questions.filter((question) => drawn.has(question));
}

/**
 * The attempt's own copy of the questions, in the order this student will see.
 * Shuffling here, once, keeps the order the same on reload and in the review.
 * True/false options are never shuffled.
 */
function toQuestionSnapshot(quiz) {
  const { shuffleQuestions, shuffleOptions } = quiz;
  const questions = drawQuestions(quiz);
  return (shuffleQuestions ? shuffle(questions) : questions).map(({ _id, ...question }) => ({
    ...question,
    options:
      shuffleOptions && question.type === 'multiple_choice'
        ? shuffle(question.options)
        : question.options,
    questionId: _id,
  }));
}

/**
 * Start a quiz, or return the attempt already in progress. Starting again
 * therefore never resets the deadline.
 */
export async function startAttempt(quizId, student) {
  const quiz = await findAvailableQuiz(quizId, student);
  await finalizeOverdueFor(student.id);
  const now = new Date();

  const active = await findActive(student.id, quiz._id);
  if (active) return { attempt: toStudentAttempt(active, now), created: false };

  const used = await Attempt.countDocuments({ studentId: student.id, quizId: quiz._id });
  if (used >= quiz.maxAttempts + (await getExtraAttempts(quiz._id, student.id))) {
    throw AppError.conflict('NO_ATTEMPTS_LEFT', 'You have used all your attempts for this quiz.');
  }

  try {
    const attempt = await Attempt.create({
      studentId: student.id,
      quizId: quiz._id,
      attemptNumber: used + 1,
      startedAt: now,
      expiresAt: new Date(now.getTime() + quiz.durationSeconds * 1000),
      quizSnapshot: {
        title: quiz.title,
        passingScorePercent: quiz.passingScorePercent,
        showAnswersAfterSubmit: quiz.showAnswersAfterSubmit,
        ...(quiz.awardsCertificate && {
          certificate: {
            lessonTitle: quiz.lessonId.title,
            teacherName: toPersonRef(quiz.teacherId)?.name,
          },
        }),
      },
      questionSnapshot: toQuestionSnapshot(quiz),
    });
    return { attempt: toStudentAttempt(attempt, now), created: true };
  } catch (error) {
    if (error.code !== DUPLICATE_KEY) throw error;
    // A simultaneous request (such as a double click) started it first.
    const winner = await findActive(student.id, quiz._id);
    if (!winner) throw AppError.conflict('ATTEMPT_CONFLICT', 'Please try starting again.');
    return { attempt: toStudentAttempt(winner, now), created: false };
  }
}

/** Someone else's attempt is reported as 404, like one that doesn't exist. */
export async function getAttempt(id, student) {
  await finalizeOverdueFor(student.id);
  const attempt = await Attempt.findOne({ _id: id, studentId: student.id }).lean();
  if (!attempt) throw notFound();
  return toStudentAttempt(attempt, new Date());
}

/** Every answer must name a question of this attempt and fit its type. */
function assertKnownAnswers(answers, questionSnapshot) {
  const questions = new Map(
    questionSnapshot.map((question) => [String(question.questionId), question]),
  );
  const details = answers.flatMap(({ questionId, selectedOptionId, text }, index) => {
    const question = questions.get(questionId);
    if (!question) {
      return { path: `answers.${index}.questionId`, message: 'Unknown question.' };
    }
    if (isTextQuestion(question)) {
      const path = `answers.${index}.text`;
      if (text === undefined) return { path, message: 'Type an answer.' };
      const max = isEssay(question) ? MAX_ESSAY_LENGTH : MAX_ANSWER_LENGTH;
      return text.length > max ? { path, message: `Use at most ${max} characters.` } : [];
    }
    if (!question.options.some((option) => option.id === selectedOptionId)) {
      return { path: `answers.${index}.selectedOptionId`, message: 'Unknown option.' };
    }
    return [];
  });
  if (details.length > 0) {
    throw new AppError('Please check the submitted fields.', {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      details,
    });
  }
}

/**
 * Save answers while the attempt is active. A save with a lower or equal
 * clientSeq than the stored one is ignored, so late or repeated requests can't
 * undo a newer choice. Returns every stored answer.
 */
export async function saveAnswers(id, input, student) {
  // Repeats only if another save to this attempt lands between the read and the write.
  for (;;) {
    const attempt = await Attempt.findOne({ _id: id, studentId: student.id }).lean();
    if (!attempt) throw notFound();
    const now = new Date();
    if (attempt.status !== 'in_progress' || now >= attempt.expiresAt) throw closed();
    assertKnownAnswers(input, attempt.questionSnapshot);

    const answers = new Map(
      (attempt.answers ?? []).map((answer) => [String(answer.questionId), answer]),
    );
    let changed = false;
    for (const answer of input) {
      if (answer.clientSeq <= (answers.get(answer.questionId)?.clientSeq ?? 0)) continue;
      answers.set(answer.questionId, { ...answer, savedAt: now });
      changed = true;
    }
    if (!changed) return toSavedAnswers(attempt.answers);

    const saved = await Attempt.findOneAndUpdate(
      { _id: id, status: 'in_progress', expiresAt: { $gt: new Date() }, __v: attempt.__v },
      { $set: { answers: [...answers.values()] }, $inc: { __v: 1 } },
      { returnDocument: 'after' },
    ).lean();
    if (saved) return toSavedAnswers(saved.answers);
  }
}

/**
 * Finish an attempt and grade the answers saved so far. Submitting again
 * returns the same result.
 */
export async function submitAttempt(id, student) {
  const attempt = await Attempt.findOne({ _id: id, studentId: student.id }).lean();
  if (!attempt) throw notFound();
  const inTime = Date.now() < attempt.expiresAt.getTime() + SUBMIT_GRACE_MS;
  const finalized = await finalizeAttempt(attempt._id, inTime ? 'submitted' : 'expired');
  return toStudentAttempt(finalized, new Date());
}

/** The student's own attempts, newest first, without questions. */
export async function listAttempts({ page, limit, quizId, status }, student) {
  await finalizeOverdueFor(student.id);
  const filter = {
    studentId: student.id,
    ...(quizId && { quizId }),
    ...(status && { status: status === 'finished' ? { $ne: 'in_progress' } : status }),
  };
  const [attempts, total] = await Promise.all([
    Attempt.find(filter)
      .select('-questionSnapshot -answers -essayGrades')
      .sort({ startedAt: -1, _id: -1 })
      .skip(toSkip({ page, limit }))
      .limit(limit)
      .lean(),
    Attempt.countDocuments(filter),
  ]);
  return buildPage({ items: attempts.map(toAttemptSummary), total, page, limit });
}
