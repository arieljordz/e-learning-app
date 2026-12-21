import { afterAll, beforeAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { hashPassword } from '../modules/auth/password.js';
import { User } from '../modules/users/user.model.js';

export const TEST_PASSWORD = 'correct-horse-battery';

/** Start an in-memory MongoDB for this test file; wipe collections between tests. */
export function useTestDatabase() {
  let mongo;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await connectDatabase(mongo.getUri(), { retries: 1 });
    await mongoose.connection.syncIndexes();
  });

  beforeEach(async () => {
    const collections = await mongoose.connection.db.collections();
    await Promise.all(collections.map((collection) => collection.deleteMany({})));
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongo?.stop();
  });
}

let counter = 0;

/** Insert a user directly (bypassing the API). Password defaults to TEST_PASSWORD. */
export async function createTestUser(overrides = {}) {
  counter += 1;
  const { password = TEST_PASSWORD, ...fields } = overrides;
  return User.create({
    firstName: 'Test',
    lastName: `User${counter}`,
    email: `user${counter}@example.test`,
    role: 'student',
    passwordHash: await hashPassword(password, 4),
    ...fields,
  });
}

/** Create a user and return a cookie-carrying supertest agent signed in as them. */
export async function signInAs(app, overrides = {}) {
  const user = await createTestUser(overrides);
  const agent = request.agent(app);
  const res = await agent
    .post('/api/v1/auth/login')
    .send({ email: user.email, password: overrides.password ?? TEST_PASSWORD });
  if (res.status !== 200)
    throw new Error(`signInAs failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { user, agent, refreshToken: parseSetCookies(res).refresh_token.value };
}

/** Parse Set-Cookie headers into { name: { value, attributes } }. */
export function parseSetCookies(res) {
  const header = res.headers['set-cookie'] ?? [];
  return Object.fromEntries(
    header.map((line) => {
      const [pair, ...attrs] = line.split(';').map((part) => part.trim());
      const [name, ...value] = pair.split('=');
      return [name, { value: value.join('='), attributes: attrs.map((a) => a.toLowerCase()) }];
    }),
  );
}
