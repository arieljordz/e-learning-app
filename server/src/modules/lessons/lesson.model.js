import mongoose from 'mongoose';

export const LESSON_TYPES = Object.freeze(['lesson', 'story', 'topic']);
export const LESSON_STATUSES = Object.freeze(['draft', 'published', 'archived']);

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
    status: { type: String, enum: LESSON_STATUSES, default: 'draft' },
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
