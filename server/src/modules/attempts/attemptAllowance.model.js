import mongoose from 'mongoose';

/** As many as a quiz itself can allow. */
export const MAX_EXTRA_ATTEMPTS = 20;

const { ObjectId } = mongoose.Schema.Types;

/** Attempts one student gets on top of a quiz's `maxAttempts` (P-41). */
const attemptAllowanceSchema = new mongoose.Schema(
  {
    quizId: { type: ObjectId, ref: 'Quiz', required: true },
    studentId: { type: ObjectId, ref: 'User', required: true },
    extraAttempts: { type: Number, required: true, min: 0, max: MAX_EXTRA_ATTEMPTS },
  },
  { timestamps: true },
);

attemptAllowanceSchema.index({ quizId: 1, studentId: 1 }, { unique: true });

export const AttemptAllowance = mongoose.model(
  'AttemptAllowance',
  attemptAllowanceSchema,
  'attemptAllowances',
);
