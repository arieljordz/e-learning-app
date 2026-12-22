import mongoose from 'mongoose';
import { answerKeyFields } from '../quizzes/quiz.model.js';

export const ATTEMPT_STATUSES = Object.freeze(['in_progress', 'submitted', 'expired']);

const { ObjectId } = mongoose.Schema.Types;

/** Copied from the quiz at the start. The answer key and explanation are server-only. */
const questionSnapshotSchema = new mongoose.Schema(
  {
    questionId: { type: ObjectId, required: true },
    type: { type: String, required: true },
    prompt: { type: String, required: true },
    options: [{ _id: false, id: String, text: String }],
    ...answerKeyFields,
    points: { type: Number, required: true },
    explanation: { type: String, default: '' },
  },
  { _id: false, id: false },
);

const answerSchema = new mongoose.Schema(
  {
    questionId: { type: ObjectId, required: true },
    // Exactly one of these, depending on the question type. An empty text is no answer.
    selectedOptionId: String,
    text: String,
    // Orders the client's saves for one question; the highest wins (P-11).
    clientSeq: { type: Number, required: true },
    savedAt: { type: Date, required: true },
  },
  { _id: false },
);

/** What a certificate says besides the quiz title; present only if the quiz gives them (P-44). */
const certificateSchema = new mongoose.Schema(
  { lessonTitle: { type: String, default: '' }, teacherName: { type: String, default: '' } },
  { _id: false },
);

/** The teacher's grade for one essay answer (P-42). */
const essayGradeSchema = new mongoose.Schema(
  {
    questionId: { type: ObjectId, required: true },
    points: { type: Number, required: true, min: 0 },
    comment: { type: String, default: '' },
  },
  { _id: false },
);

/**
 * Written when the attempt is finalized. With essays to grade it is completed
 * once, by the teacher; until then `percentage` and `passed` are null.
 */
const resultSchema = new mongoose.Schema(
  {
    earnedPoints: { type: Number, required: true },
    totalPoints: { type: Number, required: true },
    percentage: { type: Number, default: null },
    passed: { type: Boolean, default: null },
    needsGrading: { type: Boolean, default: false },
    correctCount: { type: Number, required: true },
    answeredCount: { type: Number, required: true },
    questionCount: { type: Number, required: true },
  },
  { _id: false },
);

const attemptSchema = new mongoose.Schema(
  {
    studentId: { type: ObjectId, ref: 'User', required: true },
    quizId: { type: ObjectId, ref: 'Quiz', required: true },
    // 1 for the student's first attempt at this quiz, then 2, 3, ...
    attemptNumber: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ATTEMPT_STATUSES, default: 'in_progress' },
    // Server clock only; never taken from the client.
    startedAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    submittedAt: { type: Date, default: null },
    // Later quiz edits must not change this attempt.
    quizSnapshot: {
      title: { type: String, required: true },
      passingScorePercent: { type: Number, required: true },
      showAnswersAfterSubmit: { type: Boolean, required: true },
      certificate: { type: certificateSchema, default: undefined },
    },
    questionSnapshot: { type: [questionSnapshotSchema], required: true },
    answers: { type: [answerSchema], default: [] },
    result: { type: resultSchema, default: null },
    essayGrades: { type: [essayGradeSchema], default: undefined },
    gradedBy: { type: ObjectId, ref: 'User' },
    gradedAt: Date,
  },
  { timestamps: true, optimisticConcurrency: true },
);

// At most one active attempt per student and quiz (P-09).
attemptSchema.index(
  { studentId: 1, quizId: 1 },
  { unique: true, partialFilterExpression: { status: 'in_progress' }, name: 'one_active_attempt' },
);
// Two simultaneous starts can't both take the same number, so neither can exceed maxAttempts.
attemptSchema.index({ studentId: 1, quizId: 1, attemptNumber: 1 }, { unique: true });
attemptSchema.index({ studentId: 1, startedAt: -1 });
// Teacher results and quiz summaries.
attemptSchema.index({ quizId: 1, startedAt: -1 });
// Attempts waiting for a teacher's grade.
attemptSchema.index(
  { quizId: 1, startedAt: -1 },
  { partialFilterExpression: { 'result.needsGrading': true }, name: 'needs_grading' },
);
// Background closing of abandoned attempts.
attemptSchema.index({ expiresAt: 1 }, { partialFilterExpression: { status: 'in_progress' } });

export const Attempt = mongoose.model('Attempt', attemptSchema, 'quizAttempts');
