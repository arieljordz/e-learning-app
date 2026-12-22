import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { createTestUser, signInAs, useTestDatabase } from '../../test/helpers.js';
import { Attempt } from '../attempts/attempt.model.js';
import { sweepOverdue } from '../attempts/finalize.js';
import { Class } from '../classes/class.model.js';
import { Subject } from '../subjects/subject.model.js';
import { Notification } from './notification.model.js';

const app = createApp();
const API = '/api/v1';
const URL = `${API}/notifications`;
const trueFalse = {
  type: 'true_false',
  prompt: 'SECRET prompt',
  correctOptionId: 'true',
  points: 1,
};
const essay = { type: 'essay', prompt: 'SECRET essay', points: 1 };

describe('notifications', () => {
  useTestDatabase();

  let teacher;
  let ana;
  let ben;
  let subject;

  beforeEach(async () => {
    [teacher, ana, ben] = await Promise.all([
      signInAs(app, { role: 'teacher' }),
      signInAs(app, { firstName: 'Ana' }),
      signInAs(app, { firstName: 'Ben' }),
    ]);
    subject = await Subject.create({ name: 'Science', createdBy: teacher.user._id });
  });

  const read = async (who) => (await who.agent.get(URL)).body.data;
  /** What a user has, newest first, as "type: title". */
  const inbox = async (who) =>
    (await read(who)).items.map(({ type, title }) => `${type}: ${title}`);

  const createClass = (students, name = 'Class', fields = {}) =>
    Class.create({
      name,
      teacherId: teacher.user._id,
      studentIds: students.map(({ user }) => user._id),
      ...fields,
    });

  async function createLesson(fields = {}) {
    const res = await teacher.agent
      .post(`${API}/lessons`)
      .send({ title: 'Plants', content: '<p>Text</p>', subjectId: subject.id, ...fields });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.data.lesson.id;
  }

  async function createQuiz(lessonId, fields = {}) {
    const res = await teacher.agent.post(`${API}/lessons/${lessonId}/quizzes`).send({
      title: 'Plants quiz',
      durationSeconds: 300,
      maxAttempts: 5,
      questions: [trueFalse],
      ...fields,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.data.quiz.id;
  }

  async function change(path) {
    const res = await teacher.agent.post(`${API}/${path}`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
  }

  /** A published quiz, with the publishing notifications cleared. */
  async function publishedQuiz(fields) {
    const lessonId = await createLesson();
    const quizId = await createQuiz(lessonId, fields);
    await change(`lessons/${lessonId}/publish`);
    await change(`quizzes/${quizId}/publish`);
    await Notification.deleteMany({});
    return quizId;
  }

  async function take(quizId, who = ana) {
    const started = await who.agent.post(`${API}/quizzes/${quizId}/attempts`);
    const { attempt } = started.body.data;
    const answers = attempt.questions.map(({ id, type }) => ({
      questionId: id,
      clientSeq: 1,
      ...(type === 'essay' ? { text: 'SECRET answer' } : { selectedOptionId: 'true' }),
    }));
    await who.agent.put(`${API}/attempts/${attempt.id}/answers`).send({ answers });
    return attempt;
  }

  const submit = (attempt, who = ana) => who.agent.post(`${API}/attempts/${attempt.id}/submit`);

  describe('publishing', () => {
    it('tells every active student about a lesson and its quiz, but no staff', async () => {
      const gone = await createTestUser({ isActive: false });
      const lessonId = await createLesson();
      const quizId = await createQuiz(lessonId);
      await change(`lessons/${lessonId}/publish`);
      await change(`quizzes/${quizId}/publish`);

      const { items, unreadCount } = await read(ana);
      expect(unreadCount).toBe(2);
      expect(items[0]).toEqual({
        id: expect.any(String),
        type: 'quiz_published',
        targetId: quizId,
        title: 'Plants quiz',
        isRead: false,
        createdAt: expect.any(String),
      });
      expect(items[1]).toMatchObject({ type: 'lesson_published', targetId: lessonId });
      expect(await inbox(ben)).toHaveLength(2);
      expect(await inbox(teacher)).toEqual([]);
      expect(await Notification.countDocuments({ userId: gone._id })).toBe(0);
    });

    it('tells only the students of the active classes a lesson is assigned to', async () => {
      const [mine, old] = await Promise.all([
        createClass([ana], 'Mine'),
        createClass([ben], 'Old'),
      ]);
      const lessonId = await createLesson({ classIds: [mine.id, old.id] });
      await Class.updateOne({ _id: old._id }, { isArchived: true });
      const quizId = await createQuiz(lessonId);
      await change(`lessons/${lessonId}/publish`);
      await change(`quizzes/${quizId}/publish`);
      expect(await inbox(ana)).toHaveLength(2);
      expect(await inbox(ben)).toEqual([]);
    });

    it('says nothing about a quiz whose lesson students cannot open yet', async () => {
      const lessonId = await createLesson();
      await change(`quizzes/${await createQuiz(lessonId)}/publish`);
      expect(await inbox(ana)).toEqual([]);
      await change(`lessons/${lessonId}/publish`);
      expect(await inbox(ana)).toEqual(['lesson_published: Plants']);
    });

    it('does not repeat itself when a lesson is published again', async () => {
      const lessonId = await createLesson();
      await change(`lessons/${lessonId}/publish`);
      await ana.agent.post(`${URL}/read`);
      await change(`lessons/${lessonId}/unpublish`);
      await change(`lessons/${lessonId}/publish`);
      expect(await read(ana)).toMatchObject({ unreadCount: 0, pagination: { total: 1 } });
    });

    it('tells the students of a class added to a published lesson', async () => {
      const [first, second] = await Promise.all([
        createClass([ana], 'First'),
        createClass([ben], 'Second'),
      ]);
      const lessonId = await createLesson({ classIds: [first.id] });
      const update = (classIds) =>
        teacher.agent.patch(`${API}/lessons/${lessonId}`).send({ classIds });

      // Still a draft.
      await update([first.id, second.id]);
      expect(await inbox(ben)).toEqual([]);
      await update([first.id]);
      await change(`lessons/${lessonId}/publish`);
      expect(await inbox(ben)).toEqual([]);

      await Notification.deleteMany({});
      await update([first.id, second.id]);
      expect(await inbox(ben)).toEqual(['lesson_published: Plants']);
      // Already had the lesson.
      expect(await inbox(ana)).toEqual([]);

      const other = await signInAs(app);
      await update([]);
      expect(await inbox(other)).toEqual(['lesson_published: Plants']);
    });

    it('says nothing when a lesson for everyone is limited to a class', async () => {
      const lessonId = await createLesson();
      await change(`lessons/${lessonId}/publish`);
      await Notification.deleteMany({});
      const { id } = await createClass([ana]);
      await teacher.agent.patch(`${API}/lessons/${lessonId}`).send({ classIds: [id] });
      expect(await inbox(ana)).toEqual([]);
    });
  });

  describe('quizzes', () => {
    it('asks the teacher once per quiz to grade essays, again after a new submission', async () => {
      const quizId = await publishedQuiz({ questions: [essay] });
      await submit(await take(quizId));
      await submit(await take(quizId, ben), ben);
      const { items } = await read(teacher);
      expect(items).toMatchObject([
        { type: 'grading_needed', targetId: quizId, title: 'Plants quiz', isRead: false },
      ]);
      expect(await inbox(ana)).toEqual([]);

      await teacher.agent.post(`${URL}/${items[0].id}/read`);
      await submit(await take(quizId));
      expect(await read(teacher)).toMatchObject({ unreadCount: 1, items: [{ isRead: false }] });
    });

    it('tells the student about grades and a certificate, without the content', async () => {
      const quizId = await publishedQuiz({ questions: [essay], awardsCertificate: true });
      const attempt = await take(quizId);
      await submit(attempt);
      const questionId = attempt.questions[0].id;
      const graded = await teacher.agent
        .post(`${API}/teacher/results/${attempt.id}/grades`)
        .send({ grades: [{ questionId, points: 1, comment: 'SECRET comment' }] });
      expect(graded.status).toBe(200);

      const res = await ana.agent.get(URL);
      expect(res.body.data.items.map(({ type, targetId }) => [type, targetId])).toEqual([
        ['certificate_earned', attempt.id],
        ['badge_earned', attempt.id],
        ['quiz_graded', attempt.id],
      ]);
      expect(res.text).not.toContain('SECRET');
      expect(await inbox(ben)).toEqual([]);
    });

    it('sends a certificate once, also when submits race or time runs out', async () => {
      const quizId = await publishedQuiz({ awardsCertificate: true });
      const attempt = await take(quizId);
      await Promise.all([submit(attempt), submit(attempt), submit(attempt)]);
      const earned = [
        'certificate_earned: Plants quiz',
        'badge_earned: First steps, Perfect score',
      ];
      expect(await inbox(ana)).toEqual(earned);

      const late = await take(quizId, ben);
      await Attempt.updateOne({ _id: late.id }, { expiresAt: new Date(Date.now() - 60_000) });
      await sweepOverdue();
      expect(await inbox(ben)).toEqual(earned);
    });

    it('says nothing after a quiz that earned nothing new', async () => {
      const quizId = await publishedQuiz();
      await submit(await take(quizId));
      expect(await inbox(ana)).toEqual(['badge_earned: First steps, Perfect score']);
      await Notification.deleteMany({});
      await submit(await take(quizId));
      expect([await inbox(ana), await inbox(teacher)]).toEqual([[], []]);
    });

    it('tells the student about more attempts, not about fewer', async () => {
      const quizId = await publishedQuiz();
      await submit(await take(quizId));
      await Notification.deleteMany({});
      const set = (extraAttempts) =>
        teacher.agent
          .put(`${API}/teacher/quizzes/${quizId}/students/${ana.user.id}/attempts`)
          .send({ extraAttempts });
      expect((await set(2)).status).toBe(200);
      expect(await inbox(ana)).toEqual(['extra_attempts: Plants quiz']);
      await ana.agent.post(`${URL}/read`);
      await set(2);
      await set(1);
      expect((await read(ana)).unreadCount).toBe(0);
      await set(3);
      expect(await read(ana)).toMatchObject({ unreadCount: 1, pagination: { total: 1 } });
    });

    it('never breaks a submit when sending fails', async () => {
      const attempt = await take(await publishedQuiz({ awardsCertificate: true }));
      const broken = vi.spyOn(Notification, 'bulkWrite').mockRejectedValue(new Error('down'));
      const res = await submit(attempt);
      broken.mockRestore();
      expect(res.status).toBe(200);
      expect(res.body.data.attempt.result.passed).toBe(true);
    });
  });

  describe('reading', () => {
    const send = (who, title, minutesAgo = 0) =>
      Notification.create({
        userId: who.user._id,
        type: 'lesson_published',
        targetId: String(minutesAgo).padStart(24, 'a'),
        title,
        notifiedAt: new Date(Date.now() - minutesAgo * 60_000),
      });

    it('pages newest first and counts the unread', async () => {
      await Promise.all([send(ana, 'Old', 5), send(ana, 'New', 1), send(ben, 'Other')]);
      const res = await ana.agent.get(`${URL}?limit=1&page=2`);
      expect(res.body.data).toMatchObject({
        items: [{ title: 'Old' }],
        pagination: { total: 2, totalPages: 2 },
        unreadCount: 2,
      });
      expect((await ana.agent.get(`${URL}/unread-count`)).body.data).toEqual({ unreadCount: 2 });
    });

    it('marks one or all as read, only for their owner', async () => {
      const [first, , other] = await Promise.all([
        send(ana, 'One', 1),
        send(ana, 'Two', 2),
        send(ben, 'Other'),
      ]);
      const markRead = (id) => ana.agent.post(`${URL}/${id}/read`);
      expect((await markRead(first.id)).body.data).toEqual({ unreadCount: 1 });
      expect((await markRead(first.id)).body.data).toEqual({ unreadCount: 1 });
      expect((await markRead(other.id)).status).toBe(404);
      expect((await markRead('nope')).status).toBe(400);
      expect((await ana.agent.post(`${URL}/read`)).body.data).toEqual({ unreadCount: 0 });
      expect((await read(ben)).unreadCount).toBe(1);
    });

    it('needs a signed-in user and valid paging', async () => {
      expect((await request(app).get(URL)).status).toBe(401);
      expect((await request(app).post(`${URL}/read`)).status).toBe(401);
      expect((await ana.agent.get(`${URL}?limit=1000`)).status).toBe(400);
      expect((await ana.agent.get(`${URL}?userId=${ben.user.id}`)).status).toBe(400);
    });
  });
});
