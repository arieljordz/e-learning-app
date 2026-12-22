import mongoose from 'mongoose';

export const ATTEMPT_STATUSES = Object.freeze(['in_progress', 'submitted', 'expired']);

const { ObjectId } = mongoose.Schema.Types;

/** Copied from the quiz at the start. correctOptionId and explanation are server-only. */
const questionSnapshotSchema = new mongoose.Schema(
  {
    questionId: { type: ObjectId, required: true },
    type: { type: String, required: true },
    prompt: { type: String, required: true },
    options: [{ _id: false, id: String, text: String }],
    correctOptionId: { type: String, required: true },
    points: { type: Number, required: true },
    explanation: { type: String, default: '' },
  },
  { _id: false, id: false },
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
    },
    questionSnapshot: { type: [questionSnapshotSchema], required: true },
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

export const Attempt = mongoose.model('Attempt', attemptSchema, 'quizAttempts');
