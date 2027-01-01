/**
 * Bootstrap the first admin account (there is no public registration).
 *
 *   SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... npm run create-admin -w server
 *
 * Values may also come from server/.env. Idempotent: if the email already
 * exists, nothing is changed. The password is never printed.
 */
import { z } from 'zod';
import { env } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { emailSchema, passwordSchema } from '../src/modules/auth/auth.validation.js';
import { assertChangesAllowed } from '../src/modules/backup/maintenance.js';
import { User } from '../src/modules/users/user.model.js';
import { createUser } from '../src/modules/users/users.service.js';

const inputSchema = z.object({
  SEED_ADMIN_EMAIL: emailSchema,
  SEED_ADMIN_PASSWORD: passwordSchema,
  SEED_ADMIN_FIRST_NAME: z.string().trim().min(1).max(60).default('Platform'),
  SEED_ADMIN_LAST_NAME: z.string().trim().min(1).max(60).default('Admin'),
});

async function main() {
  const parsed = inputSchema.safeParse(process.env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n  ');
    console.error(`Missing or invalid admin settings:\n  ${fields}`);
    process.exitCode = 1;
    return;
  }
  const input = parsed.data;

  await connectDatabase(env.MONGODB_URI, { retries: 1 });
  try {
    await assertChangesAllowed(); // not while a backup is being restored
    await User.init(); // ensure indexes (unique email) exist
    const existing = await User.findOne({ email: input.SEED_ADMIN_EMAIL }).lean();
    if (existing) {
      console.log(
        `User ${existing.email} already exists (role: ${existing.role}). No changes made.`,
      );
      return;
    }
    const admin = await createUser(
      {
        firstName: input.SEED_ADMIN_FIRST_NAME,
        lastName: input.SEED_ADMIN_LAST_NAME,
        email: input.SEED_ADMIN_EMAIL,
        role: 'admin',
        password: input.SEED_ADMIN_PASSWORD,
      },
      { actorId: null, bcryptRounds: env.BCRYPT_ROUNDS, mustChangePassword: false },
    );
    console.log(`Admin created: ${admin.email} (id ${admin.id}).`);
  } finally {
    await disconnectDatabase();
  }
}

main().catch((error) => {
  console.error('Failed to create admin:', error.message);
  process.exitCode = 1;
});
