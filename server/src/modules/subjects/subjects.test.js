import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { signInAs, useTestDatabase } from '../../test/helpers.js';
import { AuditLog } from '../audit/auditLog.model.js';

const app = createApp();
const URL = '/api/v1/subjects';

const createSubject = async (agent, body) => {
  const res = await agent.post(URL).send(body);
  expect(res.status).toBe(201);
  return res.body.data.subject;
};

describe('subjects API', () => {
  useTestDatabase();

  it('requires authentication', async () => {
    const res = await request(app).get(URL);
    expect(res.status).toBe(401);
  });

  it.each(['teacher', 'admin'])('lets a %s create a subject and audits it', async (role) => {
    const { user, agent } = await signInAs(app, { role });
    const subject = await createSubject(agent, { name: '  Science ', description: 'Nature' });

    expect(subject).toMatchObject({
      name: 'Science',
      description: 'Nature',
      isArchived: false,
      createdBy: { id: user.id, name: `${user.firstName} ${user.lastName}` },
    });
    expect(JSON.stringify(subject)).not.toContain(user.email);
    expect(await AuditLog.countDocuments({ action: 'subject.created' })).toBe(1);
  });

  it('blocks students from every write', async () => {
    const teacher = await signInAs(app, { role: 'teacher' });
    const { id } = await createSubject(teacher.agent, { name: 'Science' });
    const { agent } = await signInAs(app, { role: 'student' });

    const responses = await Promise.all([
      agent.post(URL).send({ name: 'Mine' }),
      agent.patch(`${URL}/${id}`).send({ name: 'Mine' }),
      agent.delete(`${URL}/${id}`),
      agent.post(`${URL}/${id}/restore`),
    ]);
    expect(responses.map((res) => res.status)).toEqual([403, 403, 403, 403]);
  });

  it('validates input and rejects unknown fields', async () => {
    const { agent } = await signInAs(app, { role: 'teacher' });
    const { id } = await createSubject(agent, { name: 'Science' });

    for (const body of [
      {},
      { name: ' ' },
      { name: 'x'.repeat(81) },
      { name: 'A', createdBy: id },
    ]) {
      const res = await agent.post(URL).send(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect((await agent.patch(`${URL}/${id}`).send({})).status).toBe(400);
    expect((await agent.get(`${URL}/not-an-id`)).status).toBe(400);
    expect((await agent.get(`${URL}/${'0'.repeat(24)}`)).status).toBe(404);
  });

  it('keeps active names unique ignoring case, but frees archived names', async () => {
    const { agent } = await signInAs(app, { role: 'teacher' });
    const first = await createSubject(agent, { name: 'Science' });

    const duplicate = await agent.post(URL).send({ name: 'SCIENCE' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('SUBJECT_NAME_TAKEN');

    expect((await agent.delete(`${URL}/${first.id}`)).status).toBe(200);
    await createSubject(agent, { name: 'science' });

    const restore = await agent.post(`${URL}/${first.id}/restore`);
    expect(restore.status).toBe(409);
    expect(restore.body.error.code).toBe('SUBJECT_NAME_TAKEN');
  });

  it('lets only the creator or an admin change a subject', async () => {
    const owner = await signInAs(app, { role: 'teacher' });
    const other = await signInAs(app, { role: 'teacher' });
    const admin = await signInAs(app, { role: 'admin' });
    const { id } = await createSubject(owner.agent, { name: 'Science' });

    expect((await other.agent.get(`${URL}/${id}`)).status).toBe(200);
    expect((await other.agent.patch(`${URL}/${id}`).send({ name: 'Taken over' })).status).toBe(403);
    expect((await other.agent.delete(`${URL}/${id}`)).status).toBe(403);

    expect((await owner.agent.patch(`${URL}/${id}`).send({ name: 'Biology' })).status).toBe(200);
    const byAdmin = await admin.agent.patch(`${URL}/${id}`).send({ description: 'Cells' });
    expect(byAdmin.body.data.subject).toMatchObject({ name: 'Biology', description: 'Cells' });
    expect(byAdmin.body.data.subject.createdBy.id).toBe(owner.user.id);
  });

  it('hides archived subjects from students', async () => {
    const teacher = await signInAs(app, { role: 'teacher' });
    const student = await signInAs(app, { role: 'student' });
    const archived = await createSubject(teacher.agent, { name: 'Old' });
    await createSubject(teacher.agent, { name: 'Current' });
    await teacher.agent.delete(`${URL}/${archived.id}`);

    const names = (res) => res.body.data.items.map((subject) => subject.name);
    expect(names(await teacher.agent.get(URL))).toEqual(['Current']);
    expect(names(await teacher.agent.get(`${URL}?status=archived`))).toEqual(['Old']);
    expect(names(await student.agent.get(`${URL}?status=archived`))).toEqual(['Current']);
    expect((await student.agent.get(`${URL}/${archived.id}`)).status).toBe(404);
    expect((await teacher.agent.get(`${URL}/${archived.id}`)).status).toBe(200);
  });

  it('searches, sorts by name, and paginates', async () => {
    const { agent } = await signInAs(app, { role: 'teacher' });
    for (const name of ['math', 'Art', 'Music (choir)']) await createSubject(agent, { name });

    const page = await agent.get(`${URL}?limit=2`);
    expect(page.body.data.items.map((s) => s.name)).toEqual(['Art', 'math']);
    expect(page.body.data.pagination).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });

    // Regex characters are matched literally.
    const search = await agent.get(URL).query({ q: '(CHOIR' });
    expect(search.body.data.items.map((s) => s.name)).toEqual(['Music (choir)']);
  });
});
