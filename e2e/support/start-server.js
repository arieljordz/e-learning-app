/**
 * Start the app as it runs in production, with an in-memory database that
 * disappears afterwards. Nothing here reads server/.env, and every setting that
 * leads to an outside service is replaced, so tests can't reach live data.
 */
import { randomBytes } from 'node:crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { ACCOUNTS, BASE_URL, PORT } from './environment.js';

// Same version as the server tests: newer ones need a recent Visual C++ runtime.
const mongo = await MongoMemoryServer.create({
  binary: { version: process.env.MONGOMS_VERSION ?? '8.0.40' },
});

Object.assign(process.env, {
  NODE_ENV: 'production',
  PORT: String(PORT),
  MONGODB_URI: mongo.getUri('elearning-e2e'),
  CORS_ORIGINS: BASE_URL,
  JWT_ACCESS_SECRET: randomBytes(48).toString('base64url'),
  COOKIE_SECURE: 'false',
  BCRYPT_ROUNDS: '4',
  RATE_LIMIT_MAX: '100000',
  AUTH_RATE_LIMIT_MAX: '100000',
  TRUST_PROXY: '0',
  STORAGE_PROVIDER: 'none',
  LOG_LEVEL: 'warn',
});

// Imported only now, because the server reads its settings while loading.
const { connectDatabase, disconnectDatabase } = await import('../../server/src/config/db.js');
const { hashPassword } = await import('../../server/src/modules/auth/password.js');
const { User } = await import('../../server/src/modules/users/user.model.js');

await connectDatabase(process.env.MONGODB_URI, { retries: 1 });
for (const { password, ...account } of Object.values(ACCOUNTS)) {
  await User.create({ ...account, passwordHash: await hashPassword(password) });
}
await disconnectDatabase();

await import('../../server/src/server.js');
