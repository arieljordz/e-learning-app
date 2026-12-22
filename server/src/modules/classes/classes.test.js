import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { createTestUser, signInAs, useTestDatabase } from '../../test/helpers.js';
import { AuditLog } from '../audit/auditLog.model.js';
import { User } from '../users/user.model.js';
import { Class, MAX_STUDENTS } from './class.model.js';

const app = createApp();
const URL = '/api/v1/classes';
const UNKNOWN_ID = '0'.repeat(24);

const createClass = async (agent, body = { name: 'Grade 7' }) => {
  const res = await agent.post(URL).send(body);
  expect(res.status).toBe(201);
  return res.body.data.class;
};
const enroll = (agent, id, ...students) =>
  agent.post(`${URL}/${id}/students`).send({ studentIds: students.map((s) => String(s.id)) });
const names = (res) => res.body.data.items.map(({ name }) => name);

describe('classes API', () => {
  useTestDatabase();

  it('requires authentication', async () => {
    expect((await request(app).get(URL)).status).toBe(401);
  });

  it('creates a class for the signed-in teacher and audits it', async () => {
    const { user, agent } = await signInAs(app, { role: 'teacher' });
    const created = await createClass(agent, { name: ' Grade 7 ', section: 'Rizal' });
    expect(created).toMatchObject({
      name: 'Grade 7',
      section: 'Rizal',
      teacher: { id: user.id },
      studentCount: 0,
      students: [],
      isArchived: false,
    });
    const entry = await AuditLog.findOne({ action: 'class.created' }).lean();
    expect(entry).toMatchObject({ targetType: 'class', metadata: { title: 'Grade 7, Rizal' } });
  });

  it('lets only teachers create, and blocks students from every staff route', async () => {
    const teacher = await signInAs(app, { role: 'teacher' });
    const admin = await signInAs(app, { role: 'admin' });
    const student = await signInAs(app);
    const { id } = await createClass(teacher.agent);
    await enroll(teacher.agent, id, student.user);

    expect((await admin.agent.post(URL).send({ name: 'Mine' })).status).toBe(403);
    const { agent, user } = student;
    const responses = await Promise.all([
      agent.post(URL).send({ name: 'Mine' }),
      agent.patch(`${URL}/${id}`).send({ name: 'Mine' }),
      agent.delete(`${URL}/${id}`),
      agent.post(`${URL}/${id}/restore`),
      agent.get(`${URL}/${id}/candidates`),
      enroll(agent, id, user),
      agent.delete(`${URL}/${id}/students/${user.id}`),
    ]);
    expect(responses.map(({ status }) => status)).toEqual(Array(7).fill(403));
  });

  it('validates input and rejects unknown fields', async () => {
    const { user, agent } = await signInAs(app, { role: 'teacher' });
    const { id } = await createClass(agent);
    for (const body of [
      {},
      { name: ' ' },
      { name: 'x'.repeat(81) },
      { name: 'A', section: 'x'.repeat(41) },
      { name: 'A', teacherId: user.id },
      { name: 'A', studentIds: [] },
    ]) {
      expect((await agent.post(URL).send(body)).status).toBe(400);
    }
    expect((await agent.patch(`${URL}/${id}`).send({})).status).toBe(400);
    expect((await agent.post(`${URL}/${id}/students`).send({ studentIds: [] })).status).toBe(400);
    expect((await agent.get(`${URL}/not-an-id`)).status).toBe(400);
    expect((await agent.delete(`${URL}/${id}/students/nope`)).status).toBe(400);
  });

  it("hides another teacher's class completely, but lets admins manage it", async () => {
    const owner = await signInAs(app, { role: 'teacher' });
    const other = await signInAs(app, { role: 'teacher' });
    const admin = await signInAs(app, { role: 'admin' });
    const student = await createTestUser();
    const { id } = await createClass(owner.agent);

    const { agent } = other;
    const responses = await Promise.all([
      agent.get(`${URL}/${id}`),
      agent.patch(`${URL}/${id}`).send({ name: 'Taken over' }),
      agent.delete(`${URL}/${id}`),
      agent.post(`${URL}/${id}/restore`),
      agent.get(`${URL}/${id}/candidates`),
      enroll(agent, id, student),
      agent.delete(`${URL}/${id}/students/${student.id}`),
    ]);
    expect(responses.map(({ status }) => status)).toEqual(Array(7).fill(404));
    expect(names(await agent.get(URL))).toEqual([]);

    expect(names(await admin.agent.get(URL))).toEqual(['Grade 7']);
    const renamed = await admin.agent.patch(`${URL}/${id}`).send({ section: 'A' });
    expect(renamed.body.data.class).toMatchObject({ section: 'A', teacher: { id: owner.user.id } });
    expect((await enroll(admin.agent, id, student)).body.data.class.studentCount).toBe(1);
  });

  it('keeps active classes of one teacher distinct', async () => {
    const { agent } = await signInAs(app, { role: 'teacher' });
    const other = await signInAs(app, { role: 'teacher' });
    const first = await createClass(agent, { name: 'Grade 7', section: 'A' });
    await createClass(agent, { name: 'Grade 7', section: 'B' });
    await createClass(other.agent, { name: 'Grade 7', section: 'A' });

    const duplicate = await agent.post(URL).send({ name: 'GRADE 7', section: 'a' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('CLASS_NAME_TAKEN');

    await agent.delete(`${URL}/${first.id}`);
    await createClass(agent, { name: 'Grade 7', section: 'A' });
    expect((await agent.post(`${URL}/${first.id}/restore`)).status).toBe(409);
  });

  it('enrolls and removes students, showing names but no email addresses', async () => {
    const { agent } = await signInAs(app, { role: 'teacher' });
    const { id } = await createClass(agent);
    const zoe = await createTestUser({ firstName: 'Zoe', lastName: 'Abad' });
    const ana = await createTestUser({ firstName: 'Ana', lastName: 'cruz' });

    const added = await enroll(agent, id, ana, zoe);
    expect(added.status).toBe(200);
    expect(added.body.data.class.students).toEqual([
      { id: zoe.id, name: 'Zoe Abad', isActive: true, canResetPassword: false },
      { id: ana.id, name: 'Ana cruz', isActive: true, canResetPassword: false },
    ]);
    expect(JSON.stringify(added.body)).not.toContain('@');

    // Adding again changes nothing and is not logged.
    expect((await enroll(agent, id, ana)).body.data.class.studentCount).toBe(2);
    expect(await AuditLog.countDocuments({ action: 'class.students_added' })).toBe(1);

    const removed = await agent.delete(`${URL}/${id}/students/${ana.id}`);
    expect(removed.body.data.class.students.map((s) => s.name)).toEqual(['Zoe Abad']);
    expect((await agent.delete(`${URL}/${id}/students/${ana.id}`)).status).toBe(200);
    expect(await AuditLog.countDocuments({ action: 'class.student_removed' })).toBe(1);
  });

  it('enrolls only active students, all or none', async () => {
    const { agent } = await signInAs(app, { role: 'teacher' });
    const { id } = await createClass(agent);
    const student = await createTestUser();
    const inactive = await createTestUser({ isActive: false });
    const teacher = await createTestUser({ role: 'teacher' });

    for (const invalid of [inactive, teacher, { id: UNKNOWN_ID }]) {
      const res = await enroll(agent, id, student, invalid);
      expect(res.status).toBe(400);
      expect(res.body.error.details[0].path).toBe('studentIds');
    }
    expect((await agent.get(`${URL}/${id}`)).body.data.class.studentCount).toBe(0);
  });

  it('keeps every student when two requests add at the same time', async () => {
    const { agent } = await signInAs(app, { role: 'teacher' });
    const { id } = await createClass(agent);
    const students = await Promise.all([1, 2, 3, 4].map(() => createTestUser()));
    await Promise.all(students.map((student) => enroll(agent, id, student)));
    expect((await agent.get(`${URL}/${id}`)).body.data.class.studentCount).toBe(4);
  });

  it('stops at the class limit', async () => {
    const { agent } = await signInAs(app, { role: 'teacher' });
    const { id } = await createClass(agent);
    const users = await User.insertMany(
      Array.from({ length: MAX_STUDENTS + 1 }, (_, index) => ({
        firstName: 'S',
        lastName: String(index),
        email: `bulk${index}@example.test`,
        role: 'student',
        passwordHash: 'x',
      })),
    );
    const [last, previous, ...rest] = users;
    await Class.updateOne({ _id: id }, { studentIds: rest.map(({ _id }) => _id) });

    const over = await enroll(agent, id, last, previous);
    expect(over.status).toBe(409);
    expect(over.body.error.code).toBe('CLASS_FULL');
    expect((await enroll(agent, id, last)).body.data.class.studentCount).toBe(MAX_STUDENTS);
    // Someone already in a full class is not an addition.
    expect((await enroll(agent, id, last)).status).toBe(200);
  });

  it('finds students to add by name or complete email address', async () => {
    const { agent } = await signInAs(app, { role: 'teacher' });
    const { id } = await createClass(agent);
    const enrolled = await createTestUser({ firstName: 'Ana', lastName: 'Reyes' });
    await createTestUser({ firstName: 'Ana Maria', lastName: 'Cruz', email: 'amc@example.test' });
    await createTestUser({ firstName: 'Ben', lastName: 'Cruz' });
    await createTestUser({ firstName: 'Ana', lastName: 'Gone', isActive: false });
    await createTestUser({ firstName: 'Ana', lastName: 'Teacher', role: 'teacher' });
    await enroll(agent, id, enrolled);

    const search = (q) => agent.get(`${URL}/${id}/candidates`).query({ q });
    expect(names(await agent.get(`${URL}/${id}/candidates`))).toEqual([
      'Ana Maria Cruz',
      'Ben Cruz',
    ]);
    expect(names(await search('cruz ana'))).toEqual(['Ana Maria Cruz']);
    expect(names(await search('AMC@example.test'))).toEqual(['Ana Maria Cruz']);
    // Part of an address finds nothing, so addresses can't be guessed piece by piece.
    expect(names(await search('amc@'))).toEqual([]);
    expect(names(await search('.*'))).toEqual([]);
    expect(JSON.stringify((await search('cruz')).body)).not.toContain('@');
  });

  it('shows students their own active classes without classmates', async () => {
    const teacher = await signInAs(app, { role: 'teacher' });
    const student = await signInAs(app);
    const classmate = await createTestUser({ firstName: 'Hidden', lastName: 'Classmate' });
    const mine = await createClass(teacher.agent, { name: 'Mine' });
    const other = await createClass(teacher.agent, { name: 'Other' });
    await enroll(teacher.agent, mine.id, student.user, classmate);
    await enroll(teacher.agent, other.id, classmate);

    const { agent } = student;
    const list = await agent.get(`${URL}?status=archived`);
    const visible = {
      id: mine.id,
      name: 'Mine',
      section: '',
      teacher: { id: teacher.user.id, name: expect.any(String) },
      hasLeaderboard: false,
    };
    expect(list.body.data.items).toEqual([visible]);
    expect((await agent.get(`${URL}/${mine.id}`)).body.data.class).toEqual(visible);
    expect((await agent.get(`${URL}/${other.id}`)).status).toBe(404);

    await teacher.agent.delete(`${URL}/${mine.id}`);
    expect(names(await agent.get(URL))).toEqual([]);
    expect((await agent.get(`${URL}/${mine.id}`)).status).toBe(404);
  });

  it('keeps archived classes unchanged until they are restored', async () => {
    const { agent } = await signInAs(app, { role: 'teacher' });
    const student = await createTestUser();
    const { id } = await createClass(agent);
    await enroll(agent, id, student);
    await agent.delete(`${URL}/${id}`);
    expect((await agent.delete(`${URL}/${id}`)).status).toBe(200);
    expect(await AuditLog.countDocuments({ action: 'class.archived' })).toBe(1);

    const blocked = await Promise.all([
      agent.patch(`${URL}/${id}`).send({ name: 'New' }),
      enroll(agent, id, student),
      agent.delete(`${URL}/${id}/students/${student.id}`),
    ]);
    expect(blocked.map((res) => res.body.error?.code)).toEqual(Array(3).fill('CLASS_ARCHIVED'));
    expect(names(await agent.get(URL))).toEqual([]);
    expect(names(await agent.get(`${URL}?status=archived`))).toEqual(['Grade 7']);

    const restored = await agent.post(`${URL}/${id}/restore`);
    expect(restored.body.data.class).toMatchObject({ isArchived: false, studentCount: 1 });
  });

  it('marks deactivated students in the class list', async () => {
    const { agent } = await signInAs(app, { role: 'teacher' });
    const student = await createTestUser();
    const { id } = await createClass(agent);
    await enroll(agent, id, student);
    await User.updateOne({ _id: student.id }, { isActive: false });
    const res = await agent.get(`${URL}/${id}`);
    expect(res.body.data.class.students).toMatchObject([{ id: student.id, isActive: false }]);
  });

  it('searches name and section, sorts, and paginates', async () => {
    const { agent } = await signInAs(app, { role: 'teacher' });
    await createClass(agent, { name: 'grade 8', section: 'Mabini' });
    await createClass(agent, { name: 'Art (club)' });
    await createClass(agent, { name: 'Grade 7', section: 'Rizal' });

    const page = await agent.get(`${URL}?limit=2`);
    expect(names(page)).toEqual(['Art (club)', 'Grade 7']);
    expect(page.body.data.pagination).toMatchObject({ total: 3, totalPages: 2 });
    expect(names(await agent.get(URL).query({ q: 'mabi' }))).toEqual(['grade 8']);
    expect(names(await agent.get(URL).query({ q: '(club' }))).toEqual(['Art (club)']);
  });
});
