/**
 * Restore a backup into a new, empty database.
 *
 *   npm run restore -w server -- <file> <new database>
 *
 * <new database> is a name on the server in MONGODB_URI, or a full mongodb://
 * address. It refuses a database that has anything in it, so it can't replace
 * existing data. Afterwards, point MONGODB_URI at the new database.
 */
import { stat } from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { emailSchema, passwordSchema } from '../src/modules/auth/auth.validation.js';
import { resolveTarget, restoreIntoEmptyDatabase } from '../src/modules/backup/backupCommands.js';

// Otherwise connecting alone would put collections in the empty database.
mongoose.set('autoCreate', false);
mongoose.set('autoIndex', false);

/** Only used for backups without admin accounts. */
function readNewAdmin() {
  const { SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD, SEED_ADMIN_FIRST_NAME, SEED_ADMIN_LAST_NAME } =
    process.env;
  if (!SEED_ADMIN_EMAIL || !SEED_ADMIN_PASSWORD) return null;
  const email = emailSchema.safeParse(SEED_ADMIN_EMAIL);
  const password = passwordSchema.safeParse(SEED_ADMIN_PASSWORD);
  if (!email.success || !password.success) {
    throw new Error('SEED_ADMIN_EMAIL or SEED_ADMIN_PASSWORD is not valid.');
  }
  return {
    email: email.data,
    password: password.data,
    firstName: SEED_ADMIN_FIRST_NAME || 'Platform',
    lastName: SEED_ADMIN_LAST_NAME || 'Admin',
  };
}

async function main() {
  const [fileArgument, target, ...rest] = process.argv.slice(2);
  if (!fileArgument || !target || rest.length > 0) {
    throw new Error('Use: npm run restore -w server -- <file> <new database>');
  }
  // npm changes the folder; a relative path is meant from where the command was typed.
  const file = path.resolve(process.env.INIT_CWD ?? process.cwd(), fileArgument);
  const { size } = await stat(file).catch(() => {
    throw new Error(`Cannot read ${file}`);
  });

  await connectDatabase(resolveTarget(target, env.MONGODB_URI), { retries: 1 });
  try {
    const { host, name } = mongoose.connection;
    console.log(`Restoring into ${name} on ${host} ...`);
    let shown = 0;
    const { counts } = await restoreIntoEmptyDatabase(file, {
      newAdmin: readNewAdmin(),
      onRead(read) {
        const percent = Math.floor((read / size) * 100);
        if (percent < shown + 10) return;
        shown = percent;
        console.log(`${percent}% read`);
      },
    });
    console.table(counts);
    console.log(`Done. To use it, set MONGODB_URI to the database ${name} and restart the server.`);
  } finally {
    await disconnectDatabase();
  }
}

main().catch((error) => {
  console.error('Restore failed:', error.message);
  process.exitCode = 1;
});
