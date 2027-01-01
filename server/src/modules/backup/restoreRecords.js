import mongoose from 'mongoose';
import { gradeAttempt } from '../attempts/grading.js';
import { sanitizeLessonHtml } from '../lessons/lessonContent.js';
import { USERS } from './backupCollections.js';
import { invalidBackup } from './backupFormat.js';

const { ObjectId, deserialize, serialize } = mongoose.mongo.BSON;

/**
 * Close an attempt that was running when the backup was made, as the app does
 * after its deadline: graded with the answers saved by then. Otherwise a student
 * could continue a quiz from the past.
 */
function closeAttempt(record) {
  // Grading expects ordinary numbers instead of database types.
  const attempt = deserialize(serialize(record));
  return {
    ...record,
    status: 'expired',
    submittedAt: null,
    result: gradeAttempt(attempt),
    __v: (attempt.__v ?? 0) + 1,
  };
}

/**
 * Accounts a restore leaves exactly as they are: every admin, and accounts that
 * were an admin when the backup was made, which is why it doesn't have them.
 */
export async function findKeptAccounts({ admins }) {
  return mongoose.connection.db
    .collection(USERS)
    .find(
      { $or: [{ role: 'admin' }, { _id: { $in: admins.map((id) => new ObjectId(id)) } }] },
      { promoteValues: false },
    )
    .toArray();
}

/**
 * Returns a function that turns a checked record into what will be stored, or null
 * to skip it. Only what must differ is changed; everything else stays identical.
 *
 * @param {{ admins: string[] }} header
 * @param {{ kept: object[], ownerId: unknown }} options `ownerId` receives what
 *   belonged to an admin who does not exist in this database
 */
export function createPreparer({ admins }, { kept, ownerId }) {
  const keptIds = new Set(kept.map(({ _id }) => _id.toHexString()));
  const keptEmails = new Set(kept.map(({ email }) => email));
  const missingAdmins = new Set(admins.filter((id) => !keptIds.has(id)));
  const owner = ownerId && new ObjectId(String(ownerId));
  const reassign = (id) => (id && missingAdmins.has(id.toHexString()) ? owner : id);

  return ({ name, references }, record) => {
    if (name === USERS) {
      // Became an admin after the backup: the account stays as it is now.
      if (keptIds.has(record._id.toHexString())) return null;
      if (keptEmails.has(record.email)) {
        throw invalidBackup(
          'An account in this backup has the same email as an admin account here. ' +
            "Change the admin's email first.",
        );
      }
    }

    const prepared = { ...record };
    if (missingAdmins.size > 0) {
      for (const [field, target] of Object.entries(references)) {
        const value = prepared[field];
        if (target !== USERS || !value) continue;
        prepared[field] = Array.isArray(value) ? value.map(reassign) : reassign(value);
      }
    }
    // A backup file can be edited, so its lessons are no safer than any other input.
    if (name === 'lessons' && prepared.content) {
      prepared.content = sanitizeLessonHtml(prepared.content);
    }
    if (name === 'quizAttempts' && prepared.status === 'in_progress') {
      try {
        return closeAttempt(prepared);
      } catch {
        throw invalidBackup('A quiz attempt in this backup has an incomplete question.');
      }
    }
    return prepared;
  };
}
