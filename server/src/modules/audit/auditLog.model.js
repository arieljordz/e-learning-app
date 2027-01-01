import mongoose from 'mongoose';

export const AUDIT_ACTIONS = Object.freeze([
  'auth.login',
  'auth.login_failed',
  'auth.logout',
  'auth.refresh_reuse_detected',
  'auth.password_changed',
  'auth.confirmation_failed',
  'user.created',
  'user.updated',
  'user.profile_updated',
  'user.activated',
  'user.deactivated',
  'user.password_reset',
  'subject.created',
  'subject.updated',
  'subject.archived',
  'subject.restored',
  'lesson.created',
  'lesson.updated',
  'lesson.published',
  'lesson.unpublished',
  'lesson.archived',
  'lesson.restored',
  'quiz.created',
  'quiz.updated',
  'quiz.published',
  'quiz.unpublished',
  'quiz.archived',
  'quiz.restored',
  'quiz.extra_attempts_set',
  'attempt.graded',
  'question_bank.created',
  'question_bank.updated',
  'question_bank.archived',
  'question_bank.restored',
  'class.created',
  'class.updated',
  'class.archived',
  'class.restored',
  'class.students_added',
  'class.student_removed',
  'backup.downloaded',
  'backup.restored',
  'backup.restore_failed',
]);

/**
 * Append-only record of security-relevant actions. Never store passwords,
 * tokens, or answer keys in `metadata`.
 */
const auditLogSchema = new mongoose.Schema(
  {
    // Null for anonymous actions (failed login with unknown email) or system scripts.
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    targetType: {
      type: String,
      enum: [
        'user',
        'session',
        'subject',
        'lesson',
        'quiz',
        'attempt',
        'class',
        'question_bank',
        null,
      ],
      default: null,
    },
    targetId: { type: mongoose.Schema.Types.ObjectId, default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    ip: { type: String, maxlength: 64 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actorId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
