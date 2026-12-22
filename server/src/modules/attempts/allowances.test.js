import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { signInAs, useTestDatabase } from '../../test/helpers.js';
import { AuditLog } from '../audit/auditLog.model.js';
import { Lesson } from '../lessons/lesson.model.js';
import { Quiz } from '../quizzes/quiz.model.js';
import { Subject } from '../subjects/subject.model.js';
import { Attempt } from './attempt.model.js';
import { AttemptAllowance } from './attemptAllowance.model.js';

const app = createApp();
const API = '/api/v1';

describe('extra attempts API', () => {
  useTestDatabase();

  let teacher;
  let otherTeacher;
  let admin;
  let ana;
  let ben;
  let quiz;

  beforeEach(async () => {
    [teacher, otherTeacher, admin, ana, ben] = await Promise.all([
      signInAs(app, { role: 'teacher' }),
      signInAs(app, { role: 'teacher' }),
      signInAs(app, { role: 'admin' }),
      signInAs(app, { role: 'student' }),
      signInAs(app, { role: 'student' }),
    ]);
    const teacherId = teacher.user._id;
    const subject = await Subject.create({ name: 'Science', createdBy: teacherId });
    const lesson = await Lesson.create({
      title: 'Plants',
      content: '<p>Text</p>',
      subjectId: subject._id,
      teacherId,
      status: 'published',
    });
    quiz = await Quiz.create({
      lessonId: lesson._id,
      teacherId,
      title: 'Plants quiz',
      durationSeconds: 300,
      passingScorePercent: 60,
      maxAttempts: 1,
      status: 'published',
      questions: [
        {
          type: 'true_false',
          prompt: 'Plants grow.',
          options: [
            { id: 'true', text: 'True' },
            { id: 'false', text: 'False' },
          ],
          correctOptionId: 'true',
          points: 1,
        },
      ],
    });
  });

  const limitUrl = (who) => `${API}/teacher/quizzes/${quiz.id}/students/${who.user.id}/attempts`;
  const give = (extraAttempts, who = ana, by = teacher) =>
    by.agent.put(limitUrl(who)).send({ extraAttempts });
  const start = (who = ana) => who.agent.post(`${API}/quizzes/${quiz.id}/attempts`);
  async function take(who = ana) {
    const res = await start(who);
    expect(res.status).toBe(201);
    const { id } = res.body.data.attempt;
    expect((await who.agent.post(`${API}/attempts/${id}/submit`)).status).toBe(200);
  }

  it('lets only this student start again, and only as often as allowed', async () => {
    await take(ana);
    await take(ben);
    expect((await start(ana)).body.error.code).toBe('NO_ATTEMPTS_LEFT');

    const res = await give(1);
    expect(res.status).toBe(200);
    expect(res.body.data.attemptLimit).toEqual({
      maxAttempts: 1,
      extraAttempts: 1,
      used: 1,
      left: 1,
    });

    await take(ana);
    expect((await start(ana)).body.error.code).toBe('NO_ATTEMPTS_LEFT');
    expect((await start(ben)).body.error.code).toBe('NO_ATTEMPTS_LEFT');
    // The earlier result is kept.
    expect(await Attempt.countDocuments({ studentId: ana.user._id, result: { $ne: null } })).toBe(
      2,
    );
  });

  it('allows one attempt when a student starts twice at the same time', async () => {
    await take();
    await give(1);
    const responses = await Promise.all([start(), start(), start()]);
    expect(responses.filter(({ status }) => status === 201)).toHaveLength(1);
    expect(await Attempt.countDocuments({ studentId: ana.user._id })).toBe(2);
  });

  it('tells the student about their own extra attempts only', async () => {
    await take(ana);
    await give(2);
    const quizOf = async ({ agent }) =>
      (await agent.get(`${API}/quizzes/${quiz.id}`)).body.data.quiz;
    expect(await quizOf(ana)).toMatchObject({ maxAttempts: 1, extraAttempts: 2 });
    expect(await quizOf(ben)).toMatchObject({ maxAttempts: 1, extraAttempts: 0 });
    expect(await quizOf(teacher)).not.toHaveProperty('extraAttempts');
  });

  it('sets the total, so repeats change nothing and it can be taken back', async () => {
    await take();
    await give(1);
    await give(1);
    expect(await AttemptAllowance.countDocuments()).toBe(1);
    expect(await AuditLog.countDocuments({ action: 'quiz.extra_attempts_set' })).toBe(1);
    expect((await teacher.agent.get(limitUrl(ana))).body.data.attemptLimit.left).toBe(1);

    expect((await give(0)).body.data.attemptLimit).toMatchObject({ extraAttempts: 0, left: 0 });
    expect((await start()).status).toBe(409);
    const last = await AuditLog.findOne({ action: 'quiz.extra_attempts_set' })
      .sort({ _id: -1 })
      .lean();
    expect(last).toMatchObject({
      targetType: 'quiz',
      metadata: {
        title: 'Plants quiz',
        studentId: ana.user.id,
        extraAttempts: 0,
        previous: 1,
      },
    });
  });

  it('never reports fewer than zero left', async () => {
    await take();
    await give(1);
    await take();
    const res = await give(0);
    expect(res.body.data.attemptLimit).toMatchObject({ used: 2, left: 0 });
  });

  it("is limited to the quiz's teacher and admins", async () => {
    await take();
    expect((await request(app).put(limitUrl(ana)).send({ extraAttempts: 1 })).status).toBe(401);
    expect((await give(1, ana, ana)).status).toBe(403);
    expect((await ana.agent.get(limitUrl(ana))).status).toBe(403);
    expect((await give(1, ana, otherTeacher)).status).toBe(404);
    expect((await otherTeacher.agent.get(limitUrl(ana))).status).toBe(404);
    expect(await AttemptAllowance.countDocuments()).toBe(0);
    expect((await give(1, ana, admin)).status).toBe(200);
  });

  it('needs a student who has taken the quiz', async () => {
    expect((await give(1, ben)).status).toBe(404);
    expect((await teacher.agent.get(limitUrl(ben))).status).toBe(404);
    expect(await AttemptAllowance.countDocuments()).toBe(0);
  });

  it('rejects invalid input', async () => {
    await take();
    for (const value of [-1, 21, 1.5, '1', null]) expect((await give(value)).status).toBe(400);
    const extra = await teacher.agent.put(limitUrl(ana)).send({ extraAttempts: 1, used: 0 });
    expect(extra.status).toBe(400);
    const badId = await teacher.agent.get(`${API}/teacher/quizzes/x/students/y/attempts`);
    expect(badId.status).toBe(400);
  });
});
