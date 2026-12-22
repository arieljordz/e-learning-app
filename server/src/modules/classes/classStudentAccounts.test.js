import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { TEST_PASSWORD, createTestUser, signInAs, useTestDatabase } from '../../test/helpers.js';
import { AuditLog } from '../audit/auditLog.model.js';
import { User } from '../users/user.model.js';
import { MAX_CREATED_PER_HOUR } from '../users/users.service.js';
import { Class, MAX_STUDENTS } from './class.model.js';

const app = createApp();
const URL = '/api/v1/classes';
const ANA = { firstName: 'Ana', lastName: 'Cruz', email: 'ana@example.test' };

const setUpClass = async (overrides = {}) => {
  const staff = await signInAs(app, { role: 'teacher' });
  const item = await Class.create({ name: 'Grade 7', teacherId: staff.user.id, ...overrides });
  return { ...staff, id: item.id };
};
const create = (agent, id, body = ANA) => agent.post(`${URL}/${id}/students/new`).send(body);
const reset = (agent, id, studentId) =>
  agent.post(`${URL}/${id}/students/${studentId}/password-reset`);
const enroll = (agent, id, studentId) =>
  agent.post(`${URL}/${id}/students`).send({ studentIds: [studentId] });
const signIn = (email, password) =>
  request(app).post('/api/v1/auth/login').send({ email, password });
const bulkUsers = (count, fields) =>
  Array.from({ length: count }, (_, index) => ({
    firstName: 'S',
    lastName: String(index),
    email: `bulk${index}@example.test`,
    role: 'student',
    passwordHash: 'x',
    ...fields,
  }));

describe('creating students in a class', () => {
  useTestDatabase();

  it('creates an enrolled student who signs in with the temporary password', async () => {
    const { agent, user, id } = await setUpClass();
    const res = await create(agent, id, { ...ANA, email: ' ANA@example.test ' });
    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toContain('no-store');
    const { student, temporaryPassword } = res.body.data;
    expect(res.body.data).toEqual({
      student: { id: expect.any(String), name: 'Ana Cruz' },
      temporaryPassword: expect.stringMatching(/^[a-z2-9]{4}(-[a-z2-9]{4}){2}$/),
    });

    const signedIn = await signIn('ana@example.test', temporaryPassword);
    expect(signedIn.status).toBe(200);
    expect(signedIn.body.data.user).toMatchObject({ role: 'student', mustChangePassword: true });

    const { students } = (await agent.get(`${URL}/${id}`)).body.data.class;
    expect(students).toEqual([
      { id: student.id, name: 'Ana Cruz', isActive: true, canResetPassword: true },
    ]);

    const entry = await AuditLog.findOne({ action: 'user.created' }).lean();
    expect(String(entry.actorId)).toBe(user.id);
    expect(await AuditLog.countDocuments({ action: 'class.students_added' })).toBe(1);
    expect(JSON.stringify(await AuditLog.find().lean())).not.toContain(temporaryPassword);
  });

  it('rejects invalid fields and any attempt to choose the role or password', async () => {
    const { agent, id } = await setUpClass();
    for (const body of [
      {},
      { ...ANA, firstName: ' ' },
      { ...ANA, email: 'ana' },
      { ...ANA, role: 'admin' },
      { ...ANA, password: 'my-own-password' },
    ]) {
      expect((await create(agent, id, body)).status).toBe(400);
    }
    expect(await User.countDocuments({ role: 'student' })).toBe(0);
  });

  it('is only for staff who manage the class', async () => {
    const { agent, id } = await setUpClass();
    const other = await signInAs(app, { role: 'teacher' });
    const admin = await signInAs(app, { role: 'admin' });
    const student = await signInAs(app);
    await enroll(agent, id, student.user.id);

    expect((await create(request(app), id)).status).toBe(401);
    expect((await create(student.agent, id)).status).toBe(403);
    expect((await create(other.agent, id)).status).toBe(404);
    expect(await User.countDocuments({ email: ANA.email })).toBe(0);
    expect((await create(admin.agent, id)).status).toBe(201);
  });

  it('changes nothing when the email is taken', async () => {
    const { agent, id } = await setUpClass();
    const existing = await createTestUser({ email: ANA.email });
    const res = await create(agent, id);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
    expect((await Class.findById(id)).studentIds).toHaveLength(0);
    expect((await signIn(existing.email, TEST_PASSWORD)).status).toBe(200);
  });

  it('creates no account for an archived or full class', async () => {
    const archived = await setUpClass({ isArchived: true });
    const blocked = await create(archived.agent, archived.id);
    expect(blocked.body.error.code).toBe('CLASS_ARCHIVED');

    const users = await User.insertMany(bulkUsers(MAX_STUDENTS));
    const full = await setUpClass({ studentIds: users.map(({ _id }) => _id) });
    const over = await create(full.agent, full.id);
    expect(over.status).toBe(409);
    expect(over.body.error.code).toBe('CLASS_FULL');
    expect(await User.countDocuments({ email: ANA.email })).toBe(0);
  });

  it('removes accounts that lose the race for the last place', async () => {
    const users = await User.insertMany(bulkUsers(MAX_STUDENTS - 1));
    const { agent, id } = await setUpClass({ studentIds: users.map(({ _id }) => _id) });
    const results = await Promise.all(
      [1, 2, 3].map((n) => create(agent, id, { ...ANA, email: `ana${n}@example.test` })),
    );
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409, 409]);
    expect(await User.countDocuments({ firstName: 'Ana' })).toBe(1);
    expect(await AuditLog.countDocuments({ action: 'user.created' })).toBe(1);
  });

  it('limits how many accounts a teacher creates per hour', async () => {
    const { agent, user, id } = await setUpClass();
    await User.insertMany(bulkUsers(MAX_CREATED_PER_HOUR, { createdBy: user.id }));
    const res = await create(agent, id);
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');

    await User.collection.updateOne(
      { email: 'bulk0@example.test' },
      { $set: { createdAt: new Date(Date.now() - 61 * 60 * 1000) } },
    );
    expect((await create(agent, id)).status).toBe(201);
  });
});

describe('resetting the password of a created student', () => {
  useTestDatabase();

  it('replaces the password and ends the sessions of the student', async () => {
    const { agent, id } = await setUpClass();
    const { student, temporaryPassword: first } = (await create(agent, id)).body.data;
    const studentAgent = request.agent(app);
    await studentAgent.post('/api/v1/auth/login').send({ email: ANA.email, password: first });

    const res = await reset(agent, id, student.id);
    expect(res.status).toBe(200);
    const { temporaryPassword } = res.body.data;
    expect(temporaryPassword).not.toBe(first);
    expect((await studentAgent.post('/api/v1/auth/refresh')).status).toBe(401);
    expect((await signIn(ANA.email, first)).status).toBe(401);
    const signedIn = await signIn(ANA.email, temporaryPassword);
    expect(signedIn.body.data.user.mustChangePassword).toBe(true);
    expect(await AuditLog.countDocuments({ action: 'user.password_reset' })).toBe(1);
  });

  it('refuses students someone else created, even after adding them to a class', async () => {
    const owner = await setUpClass();
    const { student } = (await create(owner.agent, owner.id)).body.data;
    const other = await setUpClass();
    const older = await createTestUser();

    for (const studentId of [student.id, older.id]) {
      const added = await enroll(other.agent, other.id, studentId);
      const listed = added.body.data.class.students.find((row) => row.id === studentId);
      expect(listed.canResetPassword).toBe(false);
      expect((await reset(other.agent, other.id, studentId)).status).toBe(403);
    }
    expect((await signIn(older.email, TEST_PASSWORD)).status).toBe(200);
  });

  it('refuses accounts that are deactivated or no longer students', async () => {
    const { agent, id } = await setUpClass();
    const { student } = (await create(agent, id)).body.data;
    for (const change of [{ isActive: false }, { isActive: true, role: 'admin' }]) {
      await User.updateOne({ _id: student.id }, change);
      expect((await reset(agent, id, student.id)).status).toBe(403);
    }
  });

  it('needs a class the staff member manages, with the student in it', async () => {
    const { agent, id } = await setUpClass();
    const { student } = (await create(agent, id)).body.data;
    const other = await signInAs(app, { role: 'teacher' });
    const classmate = await signInAs(app);

    expect((await reset(other.agent, id, student.id)).status).toBe(404);
    expect((await reset(classmate.agent, id, student.id)).status).toBe(403);
    expect((await reset(agent, id, 'nope')).status).toBe(400);
    await agent.delete(`${URL}/${id}/students/${student.id}`);
    expect((await reset(agent, id, student.id)).status).toBe(404);
  });
});
