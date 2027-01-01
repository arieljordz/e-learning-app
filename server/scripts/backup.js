/**
 * Save everything in the database, admin accounts included, to backups/.
 *
 *   npm run backup -w server
 *
 * Only reads the database in MONGODB_URI. The file holds private data and
 * password hashes: keep it somewhere safe.
 */
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { saveFullBackup } from '../src/modules/backup/backupCommands.js';

const FOLDER = fileURLToPath(new URL('../../backups/', import.meta.url));

// Reading must not create collections or indexes.
mongoose.set('autoCreate', false);
mongoose.set('autoIndex', false);

async function main() {
  await connectDatabase(env.MONGODB_URI, { retries: 1 });
  try {
    const { host, name } = mongoose.connection;
    console.log(`Backing up ${name} on ${host} ...`);
    const { file, counts, problem } = await saveFullBackup(FOLDER);
    console.table(counts);
    console.log(`Saved ${file}`);
    if (problem) {
      console.error(`Warning: this backup can't be restored as it is. ${problem}`);
      process.exitCode = 1;
    }
  } finally {
    await disconnectDatabase();
  }
}

main().catch((error) => {
  console.error('Backup failed:', error.message);
  process.exitCode = 1;
});
