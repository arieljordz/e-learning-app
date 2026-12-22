import mongoose from 'mongoose';
import { CONTENT_STATUSES } from '../../utils/contentStatus.js';

export const QUESTION_TYPES = Object.freeze(['multiple_choice', 'true_false']);

const { ObjectId } = mongoose.Schema.Types;

const optionSchema = new mongoose.Schema(
  { id: { type: String, required: true }, text: { type: String, required: true } },
  { _id: false, id: false },
);

/** Holds the answer key (correctOptionId, explanation): staff serializers only. */
const questionSchema = new mongoose.Schema({
  type: { type: String, enum: QUESTION_TYPES, required: true },
  prompt: { type: String, required: true },
  options: { type: [optionSchema], required: true },
  correctOptionId: { type: String, required: true },
  points: { type: Number, required: true, min: 1 },
  explanation: { type: String, default: '' },
});

const quizSchema = new mongoose.Schema(
  {
    lessonId: { type: ObjectId, ref: 'Lesson', required: true },
    // Always the lesson's owner, even when an admin creates the quiz.
    teacherId: { type: ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    instructions: { type: String, trim: true, maxlength: 2000, default: '' },
    durationSeconds: { type: Number, required: true, min: 1 },
    passingScorePercent: { type: Number, required: true, min: 0, max: 100 },
    maxAttempts: { type: Number, required: true, min: 1 },
    showAnswersAfterSubmit: { type: Boolean, default: false },
    questions: { type: [questionSchema], default: [] },
    status: { type: String, enum: CONTENT_STATUSES, default: 'draft' },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true, optimisticConcurrency: true },
);

quizSchema.index({ lessonId: 1, status: 1 });
quizSchema.index({ teacherId: 1, status: 1, updatedAt: -1 });

export const Quiz = mongoose.model('Quiz', quizSchema);
