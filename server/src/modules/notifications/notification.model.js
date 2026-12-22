import mongoose from 'mongoose';

export const NOTIFICATION_TYPES = Object.freeze([
  'lesson_published',
  'quiz_published',
  'quiz_graded',
  'extra_attempts',
  'certificate_earned',
  'badge_earned',
  'grading_needed',
]);

const KEEP_SECONDS = 90 * 24 * 60 * 60;

const { ObjectId } = mongoose.Schema.Types;

const notificationSchema = new mongoose.Schema({
  userId: { type: ObjectId, ref: 'User', required: true },
  type: { type: String, enum: NOTIFICATION_TYPES, required: true },
  // A lesson, quiz, or attempt, depending on the type.
  targetId: { type: ObjectId, required: true },
  // Title of the lesson or quiz, or names of badges. Never answers, scores, or comments.
  title: { type: String, required: true },
  readAt: { type: Date, default: null },
  // When it was sent, or last sent again.
  notifiedAt: { type: Date, required: true },
});

// One per user and event, so repeating an event can't fill the list.
notificationSchema.index({ userId: 1, type: 1, targetId: 1 }, { unique: true });
notificationSchema.index({ userId: 1, notifiedAt: -1 });
notificationSchema.index({ notifiedAt: 1 }, { expireAfterSeconds: KEEP_SECONDS });

export const Notification = mongoose.model('Notification', notificationSchema);
