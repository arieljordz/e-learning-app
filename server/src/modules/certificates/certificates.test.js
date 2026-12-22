import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { signInAs, useTestDatabase } from '../../test/helpers.js';
import { Attempt } from '../attempts/attempt.model.js';
import { Lesson } from '../lessons/lesson.model.js';
import { Quiz } from '../quizzes/quiz.model.js';
import { Subject } from '../subjects/subject.model.js';
import { User } from '../users/user.model.js';

const app = createApp();
const API = '/api/v1';
const trueFalse = {
  type: 'true_false',
  prompt: 'SECRET prompt',
  correctOptionId: 'true',
  points: 1,
};
const essay = { type: 'essay', prompt: 'SECRET essay', points: 1 };

describe('certificates', () => {
  useTestDatabase();

  let teacher;
  let otherTeacher;
  let admin;
  let ana;
  let ben;
  let lesson;

  beforeEach(async () => {
    [teacher, otherTeacher, admin, ana, ben] = await Promise.all([
      signInAs(app, { role: 'teacher', firstName: 'Tess', lastName: 'Reyes' }),
      signInAs(app, { role: 'teacher' }),
      signInAs(app, { role: 'admin' }),
      signInAs(app, { firstName: 'Ana', lastName: 'Cruz' }),
      signInAs(app, { firstName: 'Ben', lastName: 'Diaz' }),
    ]);
    const teacherId = teacher.user._id;
    const subject = await Subject.create({ name: 'Science', createdBy: teacherId });
    lesson = await Lesson.create({
      title: 'Plants',
      content: '<p>Text</p>',
      subjectId: subject._id,
      teacherId,
      status: 'published',
    });
  });

  async function publish(settings = {}) {
    const res = await teacher.agent.post(`${API}/lessons/${lesson.id}/quizzes`).send({
      title: 'Plants quiz',
      durationSeconds: 300,
      maxAttempts: 5,
      questions: [trueFalse],
      awardsCertificate: true,
      ...settings,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const { id } = res.body.data.quiz;
    expect((await teacher.agent.post(`${API}/quizzes/${id}/publish`)).status).toBe(200);
    return id;
  }

  const start = async (quizId, who = ana) =>
    (await who.agent.post(`${API}/quizzes/${quizId}/attempts`)).body.data.attempt;

  async function finish(attempt, option = 'true', who = ana) {
    const answers = attempt.questions.map(({ id, type }) => ({
      questionId: id,
      clientSeq: 1,
      ...(type === 'essay' ? { text: 'My answer' } : { selectedOptionId: option }),
    }));
    const saved = await who.agent.put(`${API}/attempts/${attempt.id}/answers`).send({ answers });
    expect(saved.status).toBe(200);
    return (await who.agent.post(`${API}/attempts/${attempt.id}/submit`)).body.data.attempt;
  }

  const get = (id, who = ana) => who.agent.get(`${API}/certificates/${id}`);
  const list = async (who = ana) => (await who.agent.get(`${API}/certificates`)).body.data.items;

  it('gives a certificate for a passed attempt, without questions or email addresses', async () => {
    const attempt = await finish(await start(await publish()));
    expect(attempt.hasCertificate).toBe(true);

    const res = await get(attempt.id);
    expect(res.status).toBe(200);
    expect(res.body.data.certificate).toEqual({
      id: attempt.id,
      studentName: 'Ana Cruz',
      quizTitle: 'Plants quiz',
      lessonTitle: 'Plants',
      teacherName: 'Tess Reyes',
      percentage: 100,
      earnedAt: attempt.submittedAt,
    });
    expect(res.text).not.toMatch(/SECRET|@/);
    expect(await list()).toEqual([res.body.data.certificate]);
  });

  it('gives none for a failed or running attempt, or when the quiz gives none', async () => {
    const quizId = await publish();
    const running = await start(quizId);
    expect((await get(running.id)).status).toBe(404);
    const failed = await finish(running, 'false');
    expect(failed.hasCertificate).toBe(false);
    expect((await get(failed.id)).status).toBe(404);

    const plain = await finish(await start(await publish({ awardsCertificate: undefined })));
    expect(plain).toMatchObject({ hasCertificate: false, result: { passed: true } });
    expect((await get(plain.id)).status).toBe(404);
    expect(await list()).toEqual([]);
  });

  it('waits for the grade when the quiz has an essay', async () => {
    const attempt = await finish(await start(await publish({ questions: [trueFalse, essay] })));
    expect(attempt.hasCertificate).toBe(false);
    expect((await get(attempt.id)).status).toBe(404);

    const { questionSnapshot } = await Attempt.findById(attempt.id).lean();
    const { questionId } = questionSnapshot.find(({ type }) => type === 'essay');
    const graded = await teacher.agent
      .post(`${API}/teacher/results/${attempt.id}/grades`)
      .send({ grades: [{ questionId, points: 1 }] });
    expect(graded.body.data.attempt.hasCertificate).toBe(true);
    const { gradedAt } = await Attempt.findById(attempt.id).lean();
    expect((await get(attempt.id)).body.data.certificate.earnedAt).toBe(gradedAt.toISOString());
  });

  it('is visible to its student, the teacher of the quiz, and admins only', async () => {
    const { id } = await finish(await start(await publish()));
    const statuses = await Promise.all(
      [ana, teacher, admin, ben, otherTeacher].map(async (who) => (await get(id, who)).status),
    );
    expect(statuses).toEqual([200, 200, 200, 404, 404]);
    expect(await list(ben)).toEqual([]);
    expect((await teacher.agent.get(`${API}/certificates`)).status).toBe(403);
    expect((await get('nope')).status).toBe(400);
  });

  it('keeps earlier certificates when the quiz or lesson changes', async () => {
    const quizId = await publish();
    const earned = await finish(await start(quizId));
    const started = await start(quizId);
    await teacher.agent
      .patch(`${API}/quizzes/${quizId}`)
      .send({ title: 'New title', awardsCertificate: false });
    await Lesson.updateOne({ _id: lesson._id }, { title: 'New lesson', status: 'archived' });

    expect((await get(earned.id)).body.data.certificate).toMatchObject({
      quizTitle: 'Plants quiz',
      lessonTitle: 'Plants',
    });
    // Started while the quiz still gave certificates.
    expect((await finish(started)).hasCertificate).toBe(true);
  });

  it('shows a corrected student name', async () => {
    const { id } = await finish(await start(await publish()));
    await User.updateOne({ _id: ana.user._id }, { firstName: 'Anna' });
    expect((await get(id)).body.data.certificate.studentName).toBe('Anna Cruz');
  });

  it('works with quizzes and attempts from before certificates', async () => {
    const quizId = await publish();
    await Quiz.collection.updateOne({}, { $unset: { awardsCertificate: '' } });
    const quiz = await ana.agent.get(`${API}/quizzes/${quizId}`);
    expect(quiz.body.data.quiz.awardsCertificate).toBe(false);
    expect((await finish(await start(quizId))).hasCertificate).toBe(false);
  });
});
