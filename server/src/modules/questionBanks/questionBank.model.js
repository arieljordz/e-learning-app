import mongoose from 'mongoose';
import { questionSchema } from '../quizzes/quiz.model.js';

/** A teacher's own collection of questions, to copy into quizzes (P-49). */
const questionBankSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    questions: { type: [questionSchema], default: [] },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true, optimisticConcurrency: true },
);

questionBankSchema.index({ teacherId: 1, isArchived: 1, updatedAt: -1 });

export const QuestionBank = mongoose.model('QuestionBank', questionBankSchema, 'questionBanks');
