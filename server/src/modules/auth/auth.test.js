import { describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../../app.js';
import { env } from '../../config/env.js';
import {
  TEST_PASSWORD,
  createTestUser,
  parseSetCookies,
  signInAs,
  useTestDatabase,
} from '../../test/helpers.js';
import { Session } from './session.model.js';
import { AuditLog } from '../audit/auditLog.model.js';
import { User } from '../users/user.model.js';
import { signAccessToken } from './tokens.js';

useTestDatabase();
const app = createApp();

/** A signed token for a session that exists. */
async function tokenFor(user, role = user.role) {
  const session = await Session.create({
    userId: user._id,
    tokenHash: `hash-${user._id}`,
    expiresAt: new Date(Date.now() + 60_000),
  });
  return signAccessToken({ userId: user._id, role, sessionId: session._id }, env);
}

const login = (body, target = request(app)) => target.post('/api/v1/auth/login').send(body);

describe('POST /api/v1/auth/login', () => {
  it('signs in with valid credentials and sets HTTP-only cookies', async () => {
    const user = await createTestUser({ email: 'teacher@example.test', role: 'teacher' });

    const res = await login({ email: 'Teacher@Example.test ', password: TEST_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ id: String(user._id), role: 'teacher' });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/);

    const cookies = parseSetCookies(res);
    expect(cookies.access_token.attributes).toEqual(
      expect.arrayContaining(['httponly', 'path=/', 'samesite=lax']),
    );
    expect(cookies.refresh_token.attributes).toEqual(
      expect.arrayContaining(['httponly', 'path=/api/v1/auth', 'samesite=lax']),
    );
    // Tokens are never in the body (no localStorage on the client).
    expect(JSON.stringify(res.body)).not.toContain(cookies.access_token.value);
  });

  it('returns the same 401 for a wrong password and an unknown email', async () => {
    await createTestUser({ email: 'known@example.test' });

    const wrongPassword = await login({ email: 'known@example.test', password: 'nope-nope' });
    const unknownEmail = await login({ email: 'ghost@example.test', password: 'nope-nope' });

    for (const res of [wrongPassword, unknownEmail]) {
      expect(res.status).toBe(401);
      expect(res.body.error).toMatchObject({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
      expect(res.headers['set-cookie']).toBeUndefined();
    }
    expect(await AuditLog.countDocuments({ action: 'auth.login_failed' })).toBe(2);
  });

  it('refuses inactive accounts', async () => {
    await createTestUser({ email: 'off@example.test', isActive: false });

    const res = await login({ email: 'off@example.test', password: TEST_PASSWORD });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('validates the request body', async () => {
    const res = await login({ email: 'not-an-email', password: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');

    const extra = await login({ email: 'a@example.test', password: 'x', role: 'admin' });
    expect(extra.status).toBe(400);
  });

  it('rate-limits repeated failed sign-ins', async () => {
    const limited = createApp({ ...env, AUTH_RATE_LIMIT_MAX: 3 });
    for (let i = 0; i < 3; i += 1) {
      const res = await login({ email: 'x@example.test', password: 'wrong' }, request(limited));
      expect(res.status).toBe(401);
    }
    const blocked = await login({ email: 'x@example.test', password: 'wrong' }, request(limited));
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    // Spelling the same address differently doesn't help.
    const variant = { email: ' X@Example.test ', password: 'wrong' };
    expect((await login(variant, request(limited))).status).toBe(429);
    // Classmates behind the same IP address can still sign in...
    const other = { email: 'y@example.test', password: 'wrong' };
    expect((await login(other, request(limited))).status).toBe(401);
    // ...but one address can't try many accounts without limit.
    const statuses = [];
    for (let i = 0; i < 30; i += 1) {
      const guess = { email: `guess${i}@example.test`, password: 'wrong' };
      statuses.push((await login(guess, request(limited))).status);
    }
    expect(statuses.at(-1)).toBe(429);
  });
});

describe('GET /api/v1/auth/me and access tokens', () => {
  it('requires authentication', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('AUTH_REQUIRED');
  });

  it('returns the current user', async () => {
    const { user, agent } = await signInAs(app, { role: 'student' });
    const res = await agent.get('/api/v1/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ id: String(user._id), email: user.email });
  });

  it('reports TOKEN_EXPIRED for an expired access token', async () => {
    const user = await createTestUser();
    const expired = jwt.sign(
      { sub: String(user._id), role: user.role, sid: 'x', exp: Math.floor(Date.now() / 1000) - 10 },
      env.JWT_ACCESS_SECRET,
      { issuer: 'elearning-api', audience: 'elearning-web' },
    );
    const res = await request(app).get('/api/v1/auth/me').set('Cookie', `access_token=${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('rejects forged tokens and alg=none tokens', async () => {
    const user = await createTestUser({ role: 'student' });
    const forged = jwt.sign(
      { sub: String(user._id), role: 'admin' },
      'wrong-secret-wrong-secret-wrong!!',
    );
    const none = jwt.sign({ sub: String(user._id), role: 'admin' }, null, { algorithm: 'none' });

    for (const token of [forged, none]) {
      const res = await request(app).get('/api/v1/auth/me').set('Cookie', `access_token=${token}`);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_TOKEN');
    }
  });

  it('rejects a token whose session no longer exists', async () => {
    const user = await createTestUser();
    const token = await tokenFor(user);
    const me = () => request(app).get('/api/v1/auth/me').set('Cookie', `access_token=${token}`);
    expect((await me()).status).toBe(200);
    await Session.deleteMany({ userId: user._id });
    expect((await me()).status).toBe(401);
  });

  it('uses the database role, not the role claimed in the token', async () => {
    const student = await createTestUser({ role: 'student' });
    const token = await tokenFor(student, 'admin');
    const res = await request(app).get('/api/v1/users').set('Cookie', `access_token=${token}`);
    expect(res.status).toBe(403);
  });

  it('rejects a still-valid token once the account is deactivated', async () => {
    const { user, agent } = await signInAs(app);
    await User.updateOne({ _id: user._id }, { isActive: false });

    const res = await agent.get('/api/v1/auth/me');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');
  });
});

describe('POST /api/v1/auth/refresh', () => {
  it('rotates the refresh token and issues new cookies', async () => {
    const { agent } = await signInAs(app);

    const res = await agent.post('/api/v1/auth/refresh');

    expect(res.status).toBe(200);
    const cookies = parseSetCookies(res);
    expect(cookies.access_token).toBeDefined();
    expect(cookies.refresh_token).toBeDefined();
    expect(await Session.countDocuments({ revokedAt: null })).toBe(1);
    expect(await Session.countDocuments({ replacedAt: { $ne: null } })).toBe(1);
  });

  it('rejects a missing or unknown refresh token and clears cookies', async () => {
    const missing = await request(app).post('/api/v1/auth/refresh');
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe('INVALID_REFRESH_TOKEN');

    const unknown = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', 'refresh_token=made-up');
    expect(unknown.status).toBe(401);
    expect(parseSetCookies(unknown).access_token.value).toBe('');
  });

  it('treats an immediate second use of a rotated token as a race, not theft', async () => {
    const { agent, refreshToken: oldRefresh } = await signInAs(app);

    await agent.post('/api/v1/auth/refresh');
    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refresh_token=${oldRefresh}`);

    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('REFRESH_SUPERSEDED');
    expect(await Session.countDocuments({ revokedAt: null })).toBe(1);
  });

  it('revokes every session when a rotated token is reused after the grace period', async () => {
    const { user, agent, refreshToken: oldRefresh } = await signInAs(app);
    await agent.post('/api/v1/auth/refresh');
    // Simulate the grace window having passed.
    await Session.updateMany(
      { replacedAt: { $ne: null } },
      { replacedAt: new Date(Date.now() - 60_000) },
    );

    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refresh_token=${oldRefresh}`);

    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('INVALID_REFRESH_TOKEN');
    expect(await Session.countDocuments({ userId: user._id, revokedAt: null })).toBe(0);
    expect(await AuditLog.countDocuments({ action: 'auth.refresh_reuse_detected' })).toBe(1);
  });

  it('refuses to refresh for a deactivated user', async () => {
    const { user, agent } = await signInAs(app);
    await User.updateOne({ _id: user._id }, { isActive: false });

    const res = await agent.post('/api/v1/auth/refresh');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');
  });
});

describe('POST /api/v1/auth/logout', () => {
  it('revokes the session and clears cookies', async () => {
    const { agent } = await signInAs(app);

    const res = await agent.post('/api/v1/auth/logout');

    expect(res.status).toBe(200);
    expect(parseSetCookies(res).access_token.value).toBe('');
    expect(await Session.countDocuments({ revokedAt: null })).toBe(0);
    expect((await agent.post('/api/v1/auth/refresh')).status).toBe(401);
  });

  it('succeeds even without a session', async () => {
    const res = await request(app).post('/api/v1/auth/logout');
    expect(res.status).toBe(200);
  });
});

describe('PATCH /api/v1/users/me/password', () => {
  it('changes the password, ends other sessions, and keeps this one signed in', async () => {
    const { user, agent } = await signInAs(app, { email: 'pw@example.test' });
    const otherDevice = request.agent(app);
    await otherDevice
      .post('/api/v1/auth/login')
      .send({ email: 'pw@example.test', password: TEST_PASSWORD });

    const res = await agent
      .patch('/api/v1/users/me/password')
      .send({ currentPassword: TEST_PASSWORD, newPassword: 'a-brand-new-passphrase' });

    expect(res.status).toBe(200);
    expect((await agent.get('/api/v1/auth/me')).status).toBe(200);
    expect((await otherDevice.post('/api/v1/auth/refresh')).status).toBe(401);
    expect((await login({ email: user.email, password: TEST_PASSWORD })).status).toBe(401);
    expect((await login({ email: user.email, password: 'a-brand-new-passphrase' })).status).toBe(
      200,
    );
  });

  it('rejects old access tokens issued before the change', async () => {
    const user = await createTestUser();
    const oldToken = await tokenFor(user);
    await User.updateOne({ _id: user._id }, { passwordChangedAt: new Date(Date.now() + 2000) });

    const res = await request(app).get('/api/v1/auth/me').set('Cookie', `access_token=${oldToken}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('requires the correct current password (400, not 401) and a valid new one', async () => {
    const { agent } = await signInAs(app);

    const wrong = await agent
      .patch('/api/v1/users/me/password')
      .send({ currentPassword: 'not-it', newPassword: 'another-long-password' });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.code).toBe('INVALID_CURRENT_PASSWORD');

    const weak = await agent
      .patch('/api/v1/users/me/password')
      .send({ currentPassword: TEST_PASSWORD, newPassword: 'short' });
    expect(weak.status).toBe(400);
    expect(weak.body.error.code).toBe('VALIDATION_ERROR');

    const tooLong = await agent
      .patch('/api/v1/users/me/password')
      .send({ currentPassword: TEST_PASSWORD, newPassword: 'é'.repeat(40) });
    expect(tooLong.status).toBe(400);
  });

  it('clears the must-change-password flag', async () => {
    const { agent } = await signInAs(app, { mustChangePassword: true });
    const res = await agent
      .patch('/api/v1/users/me/password')
      .send({ currentPassword: TEST_PASSWORD, newPassword: 'my-own-new-password' });
    expect(res.body.data.user.mustChangePassword).toBe(false);
  });
});
