import mongoose from 'mongoose';
import { CONTENT_STATUSES } from '../../utils/contentStatus.js';

export const LESSON_TYPES = Object.freeze(['lesson', 'story', 'topic']);

const lessonSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    // Always the output of sanitizeLessonHtml(); never raw client input.
    content: { type: String, default: '' },
    type: { type: String, enum: LESSON_TYPES, default: 'lesson' },
    category: { type: String, trim: true, maxlength: 60, default: '' },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Only students in these classes see the lesson. Empty (or missing, for
    // lessons older than this field) means every student.
    classIds: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Class' }], default: [] },
    status: { type: String, enum: CONTENT_STATUSES, default: 'draft' },
    // Set while published, otherwise null.
    publishedAt: { type: Date, default: null },
  },
  // Overlapping writes fail with VersionError (409) instead of mixing states.
  { timestamps: true, optimisticConcurrency: true },
);

lessonSchema.index({ teacherId: 1, status: 1, updatedAt: -1 });
lessonSchema.index({ status: 1, publishedAt: -1 });
lessonSchema.index({ subjectId: 1, status: 1, publishedAt: -1 });

export const Lesson = mongoose.model('Lesson', lessonSchema);
