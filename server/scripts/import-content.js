/**
 * Add the lessons and quizzes in server/content/*.js, as drafts.
 *
 *   npm run import-content -w server          Show what would be added. Writes nothing.
 *   npm run import-content:apply -w server    Add it.
 *   npm run import-content:review -w server   Write server/content/review.html. No database.
 *
 * The owner is the teacher SEED_TEACHER_EMAIL, created with the temporary
 * SEED_TEACHER_PASSWORD if there is no such account. The password is never printed.
 */
import { readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { z } from 'zod';
import { env } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { emailSchema, passwordSchema } from '../src/modules/auth/auth.validation.js';
import { importContent, parseContent } from '../src/modules/contentImport/contentImport.service.js';
import { renderReviewPage } from '../src/modules/contentImport/reviewPage.js';
import { assertChangesAllowed } from '../src/modules/backup/maintenance.js';
import { User } from '../src/modules/users/user.model.js';
import { createUser } from '../src/modules/users/users.service.js';

const CONTENT_DIR = new URL('../content/', import.meta.url);

const nameSchema = z.string().trim().min(1).max(60);
const teacherSchema = z.object({
  SEED_TEACHER_EMAIL: emailSchema,
  SEED_TEACHER_FIRST_NAME: nameSchema.default('Content'),
  SEED_TEACHER_LAST_NAME: nameSchema.default('Team'),
});

function parseSettings(schema) {
  const result = schema.safeParse(process.env);
  if (result.success) return result.data;
  const issues = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
  throw new Error(`Missing or invalid settings:\n${issues.join('\n')}`);
}

async function loadContent() {
  const files = (await readdir(CONTENT_DIR)).filter((name) => name.endsWith('.js')).sort();
  const modules = await Promise.all(files.map((name) => import(new URL(name, CONTENT_DIR))));
  return modules.map((module) => module.default);
}

async function findOrCreateTeacher(settings, apply) {
  const email = settings.SEED_TEACHER_EMAIL;
  const existing = await User.findOne({ email }).lean();
  if (existing) {
    if (existing.role !== 'teacher' || !existing.isActive) {
      throw new Error('SEED_TEACHER_EMAIL belongs to an account that is not an active teacher.');
    }
    console.log('teacher account: exists');
    return { id: String(existing._id), role: existing.role };
  }
  console.log('teacher account: create');
  if (!apply) return null;
  const { SEED_TEACHER_PASSWORD: password } = parseSettings(
    z.object({ SEED_TEACHER_PASSWORD: passwordSchema }),
  );
  const teacher = await createUser(
    {
      firstName: settings.SEED_TEACHER_FIRST_NAME,
      lastName: settings.SEED_TEACHER_LAST_NAME,
      email,
      role: 'teacher',
      password,
    },
    { bcryptRounds: env.BCRYPT_ROUNDS },
  );
  return { id: teacher.id, role: teacher.role };
}

async function main() {
  const mode = process.argv[2];
  if (mode && !['--apply', '--review'].includes(mode)) throw new Error(`Unknown option: ${mode}`);
  const content = await loadContent();
  // Before the teacher account is created: invalid content must leave nothing behind.
  const subjects = parseContent(content);

  if (mode === '--review') {
    const file = new URL('review.html', CONTENT_DIR);
    await writeFile(file, renderReviewPage(subjects));
    console.log(`Review page: ${fileURLToPath(file)}`);
    return;
  }

  const apply = mode === '--apply';
  const settings = parseSettings(teacherSchema);
  if (!apply) {
    // A preview must not even create collections or indexes.
    mongoose.set('autoCreate', false);
    mongoose.set('autoIndex', false);
  }
  await connectDatabase(env.MONGODB_URI, { retries: 1 });
  try {
    if (apply) {
      await assertChangesAllowed(); // not while a backup is being restored
      await User.init(); // the unique email index must exist first
    }
    const { host, name } = mongoose.connection;
    console.log(`Database: ${name} on ${host}`);
    const actor = await findOrCreateTeacher(settings, apply);
    const report = await importContent(content, { actor, apply });
    for (const { kind, title, action } of report) console.log(`${kind}: ${title}: ${action}`);
    const count = report.filter(({ action }) => action === 'create').length;
    console.log(
      apply
        ? `Added ${count} items. Lessons and quizzes are drafts.`
        : `${count} items would be added. Nothing was written.`,
    );
  } finally {
    await disconnectDatabase();
  }
}

main().catch((error) => {
  console.error('Import failed:', error.message);
  process.exitCode = 1;
});
