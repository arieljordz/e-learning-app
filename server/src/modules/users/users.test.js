import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { createTestUser, signInAs, TEST_PASSWORD, useTestDatabase } from '../../test/helpers.js';
import { Session } from '../auth/session.model.js';
import { User } from './user.model.js';

useTestDatabase();
const app = createApp();

const newUser = (overrides = {}) => ({
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@example.test',
  role: 'teacher',
  password: 'temporary-password-1',
  ...overrides,
});

describe('role boundaries on admin endpoints', () => {
  it.each([
    ['get', '/api/v1/users'],
    ['post', '/api/v1/users'],
    ['patch', '/api/v1/users/507f1f77bcf86cd799439011/status'],
    ['patch', '/api/v1/users/507f1f77bcf86cd799439011/password'],
    ['get', '/api/v1/audit-logs'],
  ])('%s %s: 401 unauthenticated, 403 for teacher and student', async (method, path) => {
    expect((await request(app)[method](path)).status).toBe(401);

    for (const role of ['teacher', 'student']) {
      const { agent } = await signInAs(app, { role });
      const res = await agent[method](path).send({});
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
  });
});

describe('POST /api/v1/users (admin)', () => {
  it('creates an account that must change its temporary password', async () => {
    const { agent } = await signInAs(app, { role: 'admin' });

    const res = await agent.post('/api/v1/users').send(newUser({ email: ' ADA@Example.TEST ' }));

    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({
      email: 'ada@example.test',
      role: 'teacher',
      isActive: true,
      mustChangePassword: true,
    });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|temporary-password-1|\$2[aby]\$/);

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'ada@example.test', password: 'temporary-password-1' });
    expect(login.status).toBe(200);
  });

  it('rejects duplicate emails with 409', async () => {
    const { agent } = await signInAs(app, { role: 'admin' });
    await agent.post('/api/v1/users').send(newUser());
    const res = await agent.post('/api/v1/users').send(newUser({ email: 'ADA@example.test' }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('validates role, email, password, and unknown fields', async () => {
    const { agent } = await signInAs(app, { role: 'admin' });
    const cases = [
      newUser({ role: 'superuser' }),
      newUser({ email: 'nope' }),
      newUser({ password: 'short' }),
      newUser({ firstName: '   ' }),
      { ...newUser(), isActive: false },
    ];
    for (const body of cases) {
      const res = await agent.post('/api/v1/users').send(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });
});

describe('GET /api/v1/users (admin list)', () => {
  it('paginates, filters, and searches safely', async () => {
    const { agent } = await signInAs(app, { role: 'admin', lastName: 'Root' });
    await createTestUser({ role: 'teacher', lastName: 'Turing' });
    await createTestUser({ role: 'student', lastName: 'Hopper', isActive: false });
    await createTestUser({ role: 'student', lastName: 'Curie' });

    const page = await agent.get('/api/v1/users?limit=2&page=2');
    expect(page.status).toBe(200);
    expect(page.body.data.items).toHaveLength(2);
    expect(page.body.data.pagination).toEqual({ page: 2, limit: 2, total: 4, totalPages: 2 });

    const students = await agent.get('/api/v1/users?role=student&isActive=true');
    expect(students.body.data.items.map((u) => u.lastName)).toEqual(['Curie']);

    const search = await agent.get('/api/v1/users?q=tur');
    expect(search.body.data.items.map((u) => u.lastName)).toEqual(['Turing']);

    // Regex metacharacters are treated literally.
    const regex = await agent.get(`/api/v1/users?q=${encodeURIComponent('.*')}`);
    expect(regex.status).toBe(200);
    expect(regex.body.data.items).toHaveLength(0);

    const sorted = await agent.get('/api/v1/users?sort=lastName');
    expect(sorted.body.data.items.map((u) => u.lastName)).toEqual([
      'Curie',
      'Hopper',
      'Root',
      'Turing',
    ]);
  });

  it('rejects invalid query parameters', async () => {
    const { agent } = await signInAs(app, { role: 'admin' });
    for (const query of ['limit=1000', 'page=0', 'sort=passwordHash', 'role=god', 'foo=bar']) {
      expect((await agent.get(`/api/v1/users?${query}`)).status).toBe(400);
    }
  });
});

describe('GET /api/v1/users/:id', () => {
  it('lets users read themselves and hides other accounts (404)', async () => {
    const { user, agent } = await signInAs(app, { role: 'student' });
    const other = await createTestUser({ role: 'student' });

    expect((await agent.get(`/api/v1/users/${user._id}`)).status).toBe(200);
    const res = await agent.get(`/api/v1/users/${other._id}`);
    expect(res.status).toBe(404);
  });

  it('lets admins read anyone and validates the id', async () => {
    const { agent } = await signInAs(app, { role: 'admin' });
    const other = await createTestUser();
    expect((await agent.get(`/api/v1/users/${other._id}`)).status).toBe(200);
    expect((await agent.get('/api/v1/users/not-an-id')).status).toBe(400);
    expect((await agent.get('/api/v1/users/507f1f77bcf86cd799439011')).status).toBe(404);
  });
});

describe('profile updates', () => {
  it('lets a user update their own names via /users/me and /users/:id', async () => {
    const { user, agent } = await signInAs(app, { role: 'student' });

    const me = await agent.patch('/api/v1/users/me').send({ firstName: 'Grace' });
    expect(me.status).toBe(200);
    expect(me.body.data.user.firstName).toBe('Grace');

    const byId = await agent.patch(`/api/v1/users/${user._id}`).send({ lastName: 'Hopper' });
    expect(byId.status).toBe(200);
    expect(byId.body.data.user.lastName).toBe('Hopper');
  });

  it('never lets a student change their own role, email, or status', async () => {
    const { user, agent } = await signInAs(app, { role: 'student' });

    for (const body of [{ role: 'admin' }, { email: 'new@example.test' }, { isActive: false }]) {
      expect((await agent.patch('/api/v1/users/me').send(body)).status).toBe(400);
      expect((await agent.patch(`/api/v1/users/${user._id}`).send(body)).status).toBe(400);
    }
    expect((await User.findById(user._id)).role).toBe('student');
  });

  it("does not let a teacher edit another user's profile", async () => {
    const { agent } = await signInAs(app, { role: 'teacher' });
    const other = await createTestUser({ role: 'teacher', firstName: 'Original' });

    const res = await agent.patch(`/api/v1/users/${other._id}`).send({ firstName: 'Hacked' });
    expect(res.status).toBe(404);
    expect((await User.findById(other._id)).firstName).toBe('Original');
  });

  it('lets admins change role and email, but not their own role', async () => {
    const { user: admin, agent } = await signInAs(app, { role: 'admin' });
    const target = await createTestUser({ role: 'student' });

    const res = await agent
      .patch(`/api/v1/users/${target._id}`)
      .send({ role: 'teacher', email: 'Promoted@Example.test' });
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ role: 'teacher', email: 'promoted@example.test' });

    const self = await agent.patch(`/api/v1/users/${admin._id}`).send({ role: 'student' });
    expect(self.status).toBe(409);
    expect(self.body.error.code).toBe('CANNOT_MODIFY_SELF');
  });

  it('returns 409 when an admin changes an email to one already in use', async () => {
    const { agent } = await signInAs(app, { role: 'admin' });
    await createTestUser({ email: 'taken@example.test' });
    const target = await createTestUser();
    const res = await agent
      .patch(`/api/v1/users/${target._id}`)
      .send({ email: 'taken@example.test' });
    expect(res.status).toBe(409);
  });
});

describe('account status and password reset (admin)', () => {
  it('deactivates a user, ends their sessions, and blocks sign-in; reactivation restores it', async () => {
    const { agent: admin } = await signInAs(app, { role: 'admin' });
    const { user, agent: student } = await signInAs(app, { role: 'student' });

    const off = await admin.patch(`/api/v1/users/${user._id}/status`).send({ isActive: false });
    expect(off.status).toBe(200);
    expect(off.body.data.user.isActive).toBe(false);
    expect(await Session.countDocuments({ userId: user._id, revokedAt: null })).toBe(0);
    expect((await student.get('/api/v1/auth/me')).status).toBe(403);

    await admin.patch(`/api/v1/users/${user._id}/status`).send({ isActive: true });
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: TEST_PASSWORD });
    expect(login.status).toBe(200);
  });

  it('prevents admins from deactivating themselves', async () => {
    const { user, agent } = await signInAs(app, { role: 'admin' });
    const res = await agent.patch(`/api/v1/users/${user._id}/status`).send({ isActive: false });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CANNOT_MODIFY_SELF');
  });

  it('sets a temporary password that must be changed and ends sessions', async () => {
    const { agent: admin } = await signInAs(app, { role: 'admin' });
    const { user, agent: student } = await signInAs(app, { role: 'student' });

    const res = await admin
      .patch(`/api/v1/users/${user._id}/password`)
      .send({ password: 'temporary-password-2' });

    expect(res.status).toBe(200);
    expect(res.body.data.user.mustChangePassword).toBe(true);
    expect((await student.post('/api/v1/auth/refresh')).status).toBe(401);
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: 'temporary-password-2' });
    expect(login.status).toBe(200);
  });
});
