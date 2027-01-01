import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import { AppError } from '../../utils/AppError.js';
import { hashPassword } from '../auth/password.js';
import { User } from '../users/user.model.js';
import { writeBackup } from './backup.service.js';
import { checkBackup } from './backupCheck.js';
import { APP_NAME, COMMAND_LIMITS } from './backupFormat.js';
import { acquireLock, assertChangesAllowed } from './maintenance.js';
import { runRestore } from './restore.service.js';

const twoDigits = (number) => String(number).padStart(2, '0');

/** e-learning-app-2027-01-31-0905.jsonl.gz, in this computer's time. */
export function backupFileName(date = new Date()) {
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(twoDigits).join('-');
  return `${APP_NAME}-${day}-${twoDigits(date.getHours())}${twoDigits(date.getMinutes())}.jsonl.gz`;
}

/**
 * Save everything, admin accounts and the activity log included. The file gets its
 * name only once it is complete. Then it is read back: `problem` says why it could
 * not be restored, if so.
 */
export async function saveFullBackup(folder) {
  await assertChangesAllowed();
  await mkdir(folder, { recursive: true });
  const file = path.join(folder, backupFileName());
  if (existsSync(file)) throw new Error(`${file} exists already. Try again in a minute.`);

  const partial = `${file}.partial`;
  let counts;
  try {
    // Readable only by this account, where the system supports that.
    counts = await writeBackup(createWriteStream(partial, { mode: 0o600, flush: true }), {
      full: true,
    });
    await rename(partial, file);
  } catch (error) {
    await rm(partial, { force: true });
    throw error;
  }

  const problem = await checkBackup(file, { limits: COMMAND_LIMITS }).then(
    () => null,
    (error) => error.message,
  );
  return { file, counts, problem };
}

const CONNECTION = /^(mongodb(?:\+srv)?:\/\/[^/?]+)(?:\/[^?]*)?(\?.*)?$/;

/** The address of a database, given as a full address or as a name on the same server. */
export function resolveTarget(target, currentUri) {
  if (/^mongodb(\+srv)?:\/\//.test(target)) return target;
  if (!/^[\w-]{1,38}$/.test(target)) {
    throw new Error('Use letters, digits, - and _ for the name of the new database.');
  }
  const [, server, options = ''] = CONNECTION.exec(currentUri);
  return `${server}/${target}${options}`;
}

async function buildAdmin({ email, password, firstName, lastName }, id) {
  const admin = new User({
    _id: id,
    firstName,
    lastName,
    email,
    role: 'admin',
    passwordHash: await hashPassword(password),
  });
  const now = new Date();
  return { ...admin.toObject(), createdAt: now, updatedAt: now };
}

/**
 * Restore into the connected database, which must be completely empty. Connect
 * with autoCreate and autoIndex off, or Mongoose puts collections in it first.
 * @param {{ email: string, password: string } | null} newAdmin needed for a backup
 *   downloaded from the website, which has no admin accounts
 */
export async function restoreIntoEmptyDatabase(file, { newAdmin = null, onRead } = {}) {
  const { db } = mongoose.connection;
  const existing = await db.listCollections({}, { nameOnly: true }).toArray();
  if (existing.some(({ name }) => !name.startsWith('system.'))) {
    throw new Error(`The database "${db.databaseName}" is not empty. Nothing was changed.`);
  }

  const lock = await acquireLock('restore');
  try {
    return await runRestore(lock, file, {
      limits: COMMAND_LIMITS,
      onRead,
      async accounts({ full, admins }) {
        if (full) return { kept: [], ownerId: null };
        if (!newAdmin) {
          throw new AppError(
            'This backup was downloaded from the website, so it has no admin account. ' +
              'Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD to create one.',
          );
        }
        // Takes the place of the first admin, and owns what belonged to any other.
        const id = new mongoose.Types.ObjectId(admins[0]);
        return { kept: [await buildAdmin(newAdmin, id)], ownerId: id };
      },
    });
  } catch (error) {
    // Leave it as empty as it was, so the command can be repeated.
    await db.dropCollection('maintenance').catch(() => {});
    throw error;
  }
}
