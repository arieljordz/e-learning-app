import { Attempt } from '../attempts/attempt.model.js';
import { AttemptAllowance } from '../attempts/attemptAllowance.model.js';
import { AuditLog } from '../audit/auditLog.model.js';
import { Class } from '../classes/class.model.js';
import { Lesson } from '../lessons/lesson.model.js';
import { Notification } from '../notifications/notification.model.js';
import { QuestionBank } from '../questionBanks/questionBank.model.js';
import { Quiz } from '../quizzes/quiz.model.js';
import { Subject } from '../subjects/subject.model.js';
import { User } from '../users/user.model.js';

const key = (...values) => values.map(String).join('|');
/** Like the unique indexes that ignore case; the database has the last word when loading. */
const caseless = (text) => String(text).toLowerCase();

/**
 * What a backup holds, in the order it is written and restored: a record only
 * refers to records of the same or an earlier collection.
 *
 * A new collection with real data must be added here. Left out on purpose:
 * sessions, and the activity log except in full backups (P-53).
 *
 * `references` lists fields with ids of other records. `unique` gives the values
 * that must differ between records, or null when the rule does not apply.
 */
export const BACKUP_COLLECTIONS = [
  {
    label: 'Teachers and students',
    model: User,
    references: { createdBy: 'users' },
    unique: [(user) => key(user.email)],
  },
  {
    label: 'Subjects',
    model: Subject,
    references: { createdBy: 'users' },
    unique: [(subject) => (subject.isArchived ? null : caseless(subject.name))],
  },
  {
    label: 'Classes',
    model: Class,
    references: { teacherId: 'users', studentIds: 'users' },
    unique: [
      (item) =>
        item.isArchived
          ? null
          : key(item.teacherId, caseless(item.name), caseless(item.section ?? '')),
    ],
  },
  {
    label: 'Lessons',
    model: Lesson,
    references: { subjectId: 'subjects', teacherId: 'users', classIds: 'classes' },
  },
  {
    label: 'Quizzes',
    model: Quiz,
    references: { lessonId: 'lessons', teacherId: 'users' },
  },
  {
    label: 'Question banks',
    model: QuestionBank,
    references: { teacherId: 'users' },
  },
  {
    label: 'Quiz attempts',
    model: Attempt,
    references: { studentId: 'users', quizId: 'quizzes', gradedBy: 'users' },
    unique: [
      (attempt) => key(attempt.studentId, attempt.quizId, attempt.attemptNumber),
      (attempt) =>
        attempt.status === 'in_progress' ? key(attempt.studentId, attempt.quizId) : null,
    ],
  },
  {
    label: 'Extra attempts',
    model: AttemptAllowance,
    references: { quizId: 'quizzes', studentId: 'users' },
    unique: [(allowance) => key(allowance.quizId, allowance.studentId)],
  },
  {
    label: 'Alerts',
    model: Notification,
    references: { userId: 'users' },
    unique: [(alert) => key(alert.userId, alert.type, alert.targetId)],
  },
  // Its entries may be about accounts that never existed, so nothing to look up.
  { label: 'Activity log', model: AuditLog, fullOnly: true },
].map((item) => ({
  references: {},
  unique: [],
  fullOnly: false,
  ...item,
  name: item.model.collection.collectionName,
}));

export const USERS = User.collection.collectionName;

/** The collections of a full backup (server command) or of a downloaded one. */
export const collectionsFor = ({ full }) =>
  BACKUP_COLLECTIONS.filter(({ fullOnly }) => full || !fullOnly);
