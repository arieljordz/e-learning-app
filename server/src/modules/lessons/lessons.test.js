import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { signInAs, useTestDatabase } from '../../test/helpers.js';
import { Attempt } from '../attempts/attempt.model.js';
import { AuditLog } from '../audit/auditLog.model.js';
import { Class } from '../classes/class.model.js';
import { Quiz } from '../quizzes/quiz.model.js';
import { Subject } from '../subjects/subject.model.js';
import { Lesson } from './lesson.model.js';
import { MAX_CONTENT_LENGTH } from './lessons.validation.js';

const app = createApp();
const URL = '/api/v1/lessons';
const MISSING_ID = '0'.repeat(24);

describe('lessons API', () => {
  useTestDatabase();

  let teacher;
  let otherTeacher;
  let student;
  let admin;
  let subject;

  beforeEach(async () => {
    [teacher, otherTeacher, student, admin] = await Promise.all([
      signInAs(app, { role: 'teacher' }),
      signInAs(app, { role: 'teacher' }),
      signInAs(app, { role: 'student' }),
      signInAs(app, { role: 'admin' }),
    ]);
    subject = await Subject.create({ name: 'Science', createdBy: teacher.user._id });
  });

  const createLesson = async (agent = teacher.agent, overrides = {}) => {
    const res = await agent
      .post(URL)
      .send({ title: 'Cells', content: '<p>Text</p>', subjectId: subject.id, ...overrides });
    expect(res.status).toBe(201);
    return res.body.data.lesson;
  };

  const createPublished = async (agent = teacher.agent, overrides = {}) => {
    const lesson = await createLesson(agent, overrides);
    const res = await agent.post(`${URL}/${lesson.id}/publish`);
    expect(res.status).toBe(200);
    return res.body.data.lesson;
  };

  const titles = (res) => res.body.data.items.map((lesson) => lesson.title);

  describe('creating', () => {
    it('creates a sanitized draft owned by the requester', async () => {
      const lesson = await createLesson(teacher.agent, {
        content: '<p onclick="x()">Hi</p><script>alert(1)</script>',
        type: 'story',
        category: 'Biology',
      });

      expect(lesson).toMatchObject({
        title: 'Cells',
        content: '<p>Hi</p>',
        type: 'story',
        category: 'Biology',
        status: 'draft',
        publishedAt: null,
        subject: { id: subject.id, name: 'Science', isArchived: false },
        teacher: { id: teacher.user.id },
      });
      const stored = await Lesson.findById(lesson.id).lean();
      expect(stored.content).toBe('<p>Hi</p>');
      expect(JSON.stringify(lesson)).not.toContain(teacher.user.email);
    });

    it('rejects anonymous users and students', async () => {
      const body = { title: 'Cells', subjectId: subject.id };
      expect((await request(app).post(URL).send(body)).status).toBe(401);
      expect((await student.agent.post(URL).send(body)).status).toBe(403);
    });

    it('rejects invalid input and server-controlled fields', async () => {
      const valid = { title: 'Cells', subjectId: subject.id };
      const invalid = [
        { subjectId: subject.id },
        { ...valid, title: ' ' },
        { ...valid, type: 'essay' },
        { ...valid, subjectId: 'nope' },
        { ...valid, subjectId: MISSING_ID },
        { ...valid, status: 'published' },
        { ...valid, teacherId: otherTeacher.user.id },
        { ...valid, publishedAt: new Date().toISOString() },
        { ...valid, content: 'x'.repeat(MAX_CONTENT_LENGTH + 1) },
      ];
      for (const body of invalid) {
        const res = await teacher.agent.post(URL).send(body);
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      }
      expect(await Lesson.countDocuments()).toBe(0);
    });

    it('rejects an archived subject', async () => {
      await Subject.updateOne({ _id: subject._id }, { isArchived: true });
      const res = await teacher.agent.post(URL).send({ title: 'Cells', subjectId: subject.id });
      expect(res.status).toBe(400);
      expect(res.body.error.details[0].path).toBe('subjectId');
    });

    it('accepts content above the default body limit, on this route only', async () => {
      const big = `<p>${'é'.repeat(150_000)}</p>`;
      expect((await createLesson(teacher.agent, { content: big })).content).toBe(big);

      const elsewhere = await teacher.agent.post('/api/v1/subjects').send({ name: big });
      expect(elsewhere.status).toBe(413);
    });
  });

  describe('student access', () => {
    it('lists and opens only published lessons', async () => {
      const draft = await createLesson(teacher.agent, { title: 'Draft' });
      const published = await createPublished(teacher.agent, { title: 'Published' });
      const archived = await createPublished(teacher.agent, { title: 'Archived' });
      await teacher.agent.delete(`${URL}/${archived.id}`);

      expect(titles(await student.agent.get(URL))).toEqual(['Published']);
      for (const status of ['draft', 'archived']) {
        expect(titles(await student.agent.get(`${URL}?status=${status}`))).toEqual([]);
      }

      const open = await student.agent.get(`${URL}/${published.id}`);
      expect(open.status).toBe(200);
      expect(open.body.data.lesson.content).toBe('<p>Text</p>');
      expect((await student.agent.get(`${URL}/${draft.id}`)).status).toBe(404);
      expect((await student.agent.get(`${URL}/${archived.id}`)).status).toBe(404);
    });

    it('loses access as soon as a lesson is unpublished', async () => {
      const lesson = await createPublished();
      expect((await student.agent.get(`${URL}/${lesson.id}`)).status).toBe(200);
      await teacher.agent.post(`${URL}/${lesson.id}/unpublish`);
      expect((await student.agent.get(`${URL}/${lesson.id}`)).status).toBe(404);
    });

    it('cannot change a published lesson', async () => {
      const { id } = await createPublished();
      const responses = await Promise.all([
        student.agent.patch(`${URL}/${id}`).send({ title: 'Hacked' }),
        student.agent.delete(`${URL}/${id}`),
        student.agent.post(`${URL}/${id}/publish`),
        student.agent.post(`${URL}/${id}/unpublish`),
        student.agent.post(`${URL}/${id}/restore`),
      ]);
      expect(responses.map((res) => res.status)).toEqual([403, 403, 403, 403, 403]);
    });
  });

  describe('teacher ownership', () => {
    it("hides another teacher's lessons and blocks every change", async () => {
      const { id } = await createPublished();
      const { agent } = otherTeacher;

      const responses = await Promise.all([
        agent.get(`${URL}/${id}`),
        agent.patch(`${URL}/${id}`).send({ title: 'Hacked' }),
        agent.delete(`${URL}/${id}`),
        agent.post(`${URL}/${id}/publish`),
        agent.post(`${URL}/${id}/unpublish`),
        agent.post(`${URL}/${id}/restore`),
      ]);
      expect(responses.map((res) => res.status)).toEqual([404, 404, 404, 404, 404, 404]);
      expect(await Lesson.findById(id).lean()).toMatchObject({
        title: 'Cells',
        status: 'published',
      });

      // The teacherId filter narrows the scope; it can't widen it.
      expect(titles(await agent.get(URL))).toEqual([]);
      expect(titles(await agent.get(`${URL}?teacherId=${teacher.user.id}`))).toEqual([]);
    });

    it('lets an admin manage any lesson without taking it over', async () => {
      const { id } = await createLesson();
      const res = await admin.agent.patch(`${URL}/${id}`).send({ title: 'Reviewed' });
      expect(res.status).toBe(200);
      expect(res.body.data.lesson.teacher.id).toBe(teacher.user.id);
      expect(titles(await admin.agent.get(`${URL}?teacherId=${teacher.user.id}`))).toEqual([
        'Reviewed',
      ]);
    });
  });

  describe('updating', () => {
    it('sanitizes content and rejects protected or empty updates', async () => {
      const { id } = await createLesson();
      const res = await teacher.agent
        .patch(`${URL}/${id}`)
        .send({ content: '<p>New</p><img src=x onerror=alert(1)>' });
      expect(res.body.data.lesson).toMatchObject({ content: '<p>New</p>', title: 'Cells' });

      for (const body of [{}, { status: 'published' }, { teacherId: otherTeacher.user.id }]) {
        expect((await teacher.agent.patch(`${URL}/${id}`).send(body)).status).toBe(400);
      }
    });

    it('keeps a published lesson from becoming empty', async () => {
      const { id } = await createPublished();
      const res = await teacher.agent.patch(`${URL}/${id}`).send({ content: '<p>&nbsp;</p>' });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('LESSON_INCOMPLETE');
      expect((await Lesson.findById(id)).content).toBe('<p>Text</p>');
    });

    it('allows edits while the current subject is archived, but not moves into one', async () => {
      const { id } = await createLesson();
      const old = await Subject.create({
        name: 'Old',
        createdBy: teacher.user._id,
        isArchived: true,
      });
      await Subject.updateOne({ _id: subject._id }, { isArchived: true });

      const same = { title: 'Still editable', subjectId: subject.id };
      expect((await teacher.agent.patch(`${URL}/${id}`).send(same)).status).toBe(200);
      const move = await teacher.agent.patch(`${URL}/${id}`).send({ subjectId: old.id });
      expect(move.status).toBe(400);
    });

    it('reports overlapping writes as a conflict', async () => {
      const { id } = await createLesson();
      const [first, second] = await Promise.all([Lesson.findById(id), Lesson.findById(id)]);
      first.status = 'archived';
      await first.save();
      second.title = 'Stale';
      await expect(second.save()).rejects.toMatchObject({ name: 'VersionError' });
    });
  });

  describe('status changes', () => {
    it('goes through publish, unpublish, archive, and restore', async () => {
      const { id } = await createLesson();
      const act = async (method, path = '') => {
        const res = await teacher.agent[method](`${URL}/${id}${path}`);
        return [res.status, res.body.data?.lesson.status ?? res.body.error.code];
      };

      expect(await act('post', '/publish')).toEqual([200, 'published']);
      expect((await Lesson.findById(id)).publishedAt).toBeInstanceOf(Date);
      expect(await act('post', '/restore')).toEqual([409, 'INVALID_LESSON_STATUS']);
      expect(await act('post', '/unpublish')).toEqual([200, 'draft']);
      expect((await Lesson.findById(id)).publishedAt).toBeNull();
      expect(await act('delete')).toEqual([200, 'archived']);
      expect(await act('post', '/publish')).toEqual([409, 'INVALID_LESSON_STATUS']);

      const edit = await teacher.agent.patch(`${URL}/${id}`).send({ title: 'x' });
      expect(edit.body.error.code).toBe('LESSON_ARCHIVED');
      expect(await act('post', '/restore')).toEqual([200, 'draft']);
      // Archiving is a soft delete.
      expect(await Lesson.countDocuments()).toBe(1);
    });

    it('treats a repeated publish as a no-op', async () => {
      const lesson = await createPublished();
      const again = await teacher.agent.post(`${URL}/${lesson.id}/publish`);
      expect(again.status).toBe(200);
      expect(again.body.data.lesson.publishedAt).toBe(lesson.publishedAt);
      expect(await AuditLog.countDocuments({ action: 'lesson.published' })).toBe(1);
    });

    it('requires content and an active subject to publish', async () => {
      const empty = await createLesson(teacher.agent, { content: '<p></p>' });
      const res = await teacher.agent.post(`${URL}/${empty.id}/publish`);
      expect([res.status, res.body.error.code]).toEqual([409, 'LESSON_INCOMPLETE']);

      const lesson = await createLesson();
      await Subject.updateOne({ _id: subject._id }, { isArchived: true });
      const blocked = await teacher.agent.post(`${URL}/${lesson.id}/publish`);
      expect([blocked.status, blocked.body.error.code]).toEqual([409, 'SUBJECT_ARCHIVED']);
    });
  });

  describe('listing', () => {
    it('filters, searches, sorts, and paginates without sending content', async () => {
      const math = await Subject.create({ name: 'Math', createdBy: teacher.user._id });
      await createLesson(teacher.agent, { title: 'Beta', category: 'C++ (intro)' });
      await createPublished(teacher.agent, { title: 'Alpha', type: 'story' });
      await createLesson(teacher.agent, { title: 'Gamma', subjectId: math.id });
      const gone = await createLesson(teacher.agent, { title: 'Gone' });
      await teacher.agent.delete(`${URL}/${gone.id}`);

      const get = (query) => teacher.agent.get(URL).query({ sort: 'title', ...query });
      expect(titles(await get({}))).toEqual(['Alpha', 'Beta', 'Gamma']);
      expect(titles(await get({ sort: '-title' }))).toEqual(['Gamma', 'Beta', 'Alpha']);
      expect(titles(await get({ status: 'archived' }))).toEqual(['Gone']);
      expect(titles(await get({ status: 'published' }))).toEqual(['Alpha']);
      expect(titles(await get({ type: 'story' }))).toEqual(['Alpha']);
      expect(titles(await get({ subjectId: math.id }))).toEqual(['Gamma']);
      expect(titles(await get({ q: 'c++ (' }))).toEqual(['Beta']);

      const page = await get({ page: 2, limit: 2 });
      expect(titles(page)).toEqual(['Gamma']);
      expect(page.body.data.pagination).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
      expect(page.body.data.items[0]).not.toHaveProperty('content');
    });

    it('rejects unknown filters and handles missing lessons', async () => {
      expect((await teacher.agent.get(`${URL}?status=secret`)).status).toBe(400);
      expect((await teacher.agent.get(`${URL}?sort=content`)).status).toBe(400);
      expect((await teacher.agent.get(`${URL}?status[$ne]=x`)).status).toBe(400);
      expect((await teacher.agent.get(`${URL}/${MISSING_ID}`)).status).toBe(404);
    });
  });

  describe('assigning to classes', () => {
    let outsider;
    let classA;

    const createClass = (owner, name, students = [], fields = {}) =>
      Class.create({
        name,
        teacherId: owner.user._id,
        studentIds: students.map(({ user }) => user._id),
        ...fields,
      });

    beforeEach(async () => {
      outsider = await signInAs(app, { role: 'student' });
      classA = await createClass(teacher, 'Class A', [student]);
    });

    it('shows an assigned lesson only to students in the class', async () => {
      const lesson = await createPublished(teacher.agent, { classIds: [classA.id] });
      expect(lesson.classes).toEqual([
        { id: classA.id, name: 'Class A', section: '', isArchived: false },
      ]);

      expect(titles(await student.agent.get(URL))).toEqual(['Cells']);
      expect((await student.agent.get(`${URL}/${lesson.id}`)).status).toBe(200);

      const hidden = await outsider.agent.get(`${URL}?q=Cells&subjectId=${subject.id}`);
      expect(hidden.body.data).toMatchObject({ items: [], pagination: { total: 0 } });
      expect((await outsider.agent.get(`${URL}/${lesson.id}`)).status).toBe(404);
      expect((await outsider.agent.get(`${URL}/${lesson.id}/quizzes`)).status).toBe(404);
    });

    it('never tells students which classes a lesson is assigned to', async () => {
      const lesson = await createPublished(teacher.agent, { classIds: [classA.id] });
      const one = await student.agent.get(`${URL}/${lesson.id}`);
      const all = await student.agent.get(URL);
      expect(JSON.stringify([one.body, all.body])).not.toMatch(/classes|classIds|Class A/);
    });

    it('keeps unassigned lessons visible to every student, also those without the field', async () => {
      const lesson = await createPublished();
      expect(lesson.classes).toEqual([]);
      expect((await outsider.agent.get(`${URL}/${lesson.id}`)).status).toBe(200);

      await Lesson.collection.updateOne({ title: 'Cells' }, { $unset: { classIds: '' } });
      expect((await outsider.agent.get(`${URL}/${lesson.id}`)).status).toBe(200);
      expect(titles(await outsider.agent.get(URL))).toEqual(['Cells']);
      const staff = await teacher.agent.get(`${URL}/${lesson.id}`);
      expect(staff.body.data.lesson.classes).toEqual([]);
    });

    it('does not show assigned drafts', async () => {
      const lesson = await createLesson(teacher.agent, { classIds: [classA.id] });
      expect((await student.agent.get(`${URL}/${lesson.id}`)).status).toBe(404);
    });

    it('follows changes to the assignment, the class, and its students', async () => {
      const lesson = await createPublished(teacher.agent, { classIds: [classA.id] });
      const status = async ({ agent }) => (await agent.get(`${URL}/${lesson.id}`)).status;
      const classUrl = `/api/v1/classes/${classA.id}`;

      await teacher.agent.delete(`${classUrl}/students/${student.user.id}`);
      expect(await status(student)).toBe(404);
      await teacher.agent.post(`${classUrl}/students`).send({ studentIds: [outsider.user.id] });
      expect(await status(outsider)).toBe(200);

      // Archiving its only class must hide the lesson, not open it to everyone.
      await teacher.agent.delete(classUrl);
      expect([await status(student), await status(outsider)]).toEqual([404, 404]);

      const res = await teacher.agent.patch(`${URL}/${lesson.id}`).send({ classIds: [] });
      expect(res.body.data.lesson.classes).toEqual([]);
      expect([await status(student), await status(outsider)]).toEqual([200, 200]);
    });

    it('protects quizzes and new attempts, but keeps attempts already started', async () => {
      const lesson = await createPublished(teacher.agent, { classIds: [classA.id] });
      const quiz = await Quiz.create({
        lessonId: lesson.id,
        teacherId: teacher.user._id,
        title: 'Cells quiz',
        durationSeconds: 300,
        passingScorePercent: 60,
        maxAttempts: 2,
        status: 'published',
        questions: [
          {
            type: 'true_false',
            prompt: 'Cells are small.',
            options: [
              { id: 'true', text: 'True' },
              { id: 'false', text: 'False' },
            ],
            correctOptionId: 'true',
            points: 1,
          },
        ],
      });
      const quizUrl = `/api/v1/quizzes/${quiz.id}`;

      expect((await outsider.agent.get(quizUrl)).status).toBe(404);
      expect((await outsider.agent.post(`${quizUrl}/attempts`)).status).toBe(404);
      expect(await Attempt.countDocuments()).toBe(0);

      expect((await student.agent.get(quizUrl)).status).toBe(200);
      const started = await student.agent.post(`${quizUrl}/attempts`);
      expect(started.status).toBe(201);
      await Class.updateOne({ _id: classA._id }, { studentIds: [] });

      const attemptUrl = `/api/v1/attempts/${started.body.data.attempt.id}`;
      expect((await student.agent.get(attemptUrl)).status).toBe(200);
      expect((await student.agent.post(`${attemptUrl}/submit`)).status).toBe(200);
      expect((await student.agent.post(`${quizUrl}/attempts`)).status).toBe(404);
    });

    it("accepts only active classes of the lesson's teacher", async () => {
      const [foreign, archived] = await Promise.all([
        createClass(otherTeacher, 'Foreign'),
        createClass(teacher, 'Old', [], { isArchived: true }),
      ]);
      const body = { title: 'Cells', subjectId: subject.id };
      for (const classId of [foreign.id, archived.id, MISSING_ID]) {
        const res = await teacher.agent.post(URL).send({ ...body, classIds: [classA.id, classId] });
        expect(res.status).toBe(400);
        expect(res.body.error.details[0].path).toBe('classIds');
      }
      expect((await teacher.agent.post(URL).send({ ...body, classIds: ['x'] })).status).toBe(400);

      const lesson = await createLesson();
      const patch = (agent, classIds) => agent.patch(`${URL}/${lesson.id}`).send({ classIds });
      expect((await patch(admin.agent, [foreign.id])).status).toBe(400);
      expect((await patch(otherTeacher.agent, [foreign.id])).status).toBe(404);
      const byAdmin = await patch(admin.agent, [classA.id, classA.id.toUpperCase()]);
      expect(byAdmin.body.data.lesson.classes).toHaveLength(1);
    });

    it('keeps a class that was archived after the lesson was assigned to it', async () => {
      const lesson = await createLesson(teacher.agent, { classIds: [classA.id] });
      await teacher.agent.delete(`/api/v1/classes/${classA.id}`);
      const classB = await createClass(teacher, 'Class B');
      const res = await teacher.agent
        .patch(`${URL}/${lesson.id}`)
        .send({ classIds: [classA.id, classB.id] });
      expect(res.status).toBe(200);
      expect(res.body.data.lesson.classes.map((item) => item.isArchived)).toEqual([true, false]);
    });

    it('filters classes by teacher', async () => {
      await createClass(otherTeacher, 'Foreign');
      const url = `/api/v1/classes?teacherId=${teacher.user.id}`;
      const names = (res) => res.body.data.items.map(({ name }) => name);
      expect(names(await admin.agent.get(url))).toEqual(['Class A']);
      expect(names(await otherTeacher.agent.get(url))).toEqual([]);
    });
  });
});
