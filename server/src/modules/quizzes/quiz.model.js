import mongoose from 'mongoose';
import { CONTENT_STATUSES } from '../../utils/contentStatus.js';

export const QUESTION_TYPES = Object.freeze([
  'multiple_choice',
  'true_false',
  'fill_blank',
  'essay',
]);

const { ObjectId } = mongoose.Schema.Types;

const optionSchema = new mongoose.Schema(
  { id: { type: String, required: true }, text: { type: String, required: true } },
  { _id: false, id: false },
);

/** Graded by the teacher; has no answer key (P-42). */
export const isEssay = (question) => question.type === 'essay';

/** Answered by typing instead of choosing an option. */
export const isTextQuestion = (question) => question.type === 'fill_blank' || isEssay(question);

/** Fields that hold the right answer. Shared with the attempt's snapshot. */
export const answerKeyFields = {
  correctOptionId: {
    type: String,
    required() {
      return !isTextQuestion(this);
    },
  },
  // Undefined for other types, rather than an empty list.
  acceptedAnswers: { type: [String], default: undefined },
};

/** Holds the answer key and explanation: staff serializers only. */
export const questionSchema = new mongoose.Schema({
  type: { type: String, enum: QUESTION_TYPES, required: true },
  prompt: { type: String, required: true },
  options: { type: [optionSchema], required: true },
  ...answerKeyFields,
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
    // Applied once, when an attempt starts (P-40).
    shuffleQuestions: { type: Boolean, default: false },
    shuffleOptions: { type: Boolean, default: false },
    // How many questions to pick at random for each attempt; null asks all (P-50).
    questionsPerAttempt: { type: Number, default: null, min: 1 },
    awardsCertificate: { type: Boolean, default: false },
    questions: { type: [questionSchema], default: [] },
    status: { type: String, enum: CONTENT_STATUSES, default: 'draft' },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true, optimisticConcurrency: true },
);

quizSchema.index({ lessonId: 1, status: 1 });
quizSchema.index({ teacherId: 1, status: 1, updatedAt: -1 });

export const Quiz = mongoose.model('Quiz', quizSchema);
