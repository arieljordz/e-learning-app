import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { signInAs, useTestDatabase } from '../../test/helpers.js';
import { Attempt } from '../attempts/attempt.model.js';
import { Class } from '../classes/class.model.js';
import { Lesson } from '../lessons/lesson.model.js';
import { Subject } from '../subjects/subject.model.js';

const app = createApp();
const API = '/api/v1';
const QUESTIONS = [
  {
    type: 'multiple_choice',
    prompt: 'Pick A',
    options: [
      { id: 'a', text: 'A' },
      { id: 'b', text: 'B' },
    ],
    correctOptionId: 'a',
    points: 2,
  },
  { type: 'fill_blank', prompt: 'Two?', acceptedAnswers: ['two'], points: 1 },
  { type: 'essay', prompt: 'Why?', points: 1 },
];

describe('analytics', () => {
  useTestDatabase();

  let teacher;
  let otherTeacher;
  let admin;
  let ana;
  let ben;
  let lesson;

  beforeEach(async () => {
    [teacher, otherTeacher, admin, ana, ben] = await Promise.all([
      signInAs(app, { role: 'teacher' }),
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

  async function publish(questions, title = 'Quiz') {
    const res = await teacher.agent
      .post(`${API}/lessons/${lesson.id}/quizzes`)
      .send({ title, durationSeconds: 300, maxAttempts: 5, questions });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const { id } = res.body.data.quiz;
    await teacher.agent.post(`${API}/quizzes/${id}/publish`);
    return id;
  }

  /** Answers in the order of the questions; null leaves one out. */
  async function take(who, quizId, given) {
    const { attempt } = (await who.agent.post(`${API}/quizzes/${quizId}/attempts`)).body.data;
    const answers = attempt.questions.flatMap(({ id, type }, index) =>
      given[index] === null
        ? []
        : {
            questionId: id,
            clientSeq: 1,
            ...(type === 'multiple_choice'
              ? { selectedOptionId: given[index] }
              : { text: given[index] }),
          },
    );
    if (answers.length > 0) {
      const saved = await who.agent.put(`${API}/attempts/${attempt.id}/answers`).send({ answers });
      expect(saved.status).toBe(200);
    }
    await who.agent.post(`${API}/attempts/${attempt.id}/submit`);
    return attempt;
  }

  const quizAnalytics = async (id, query = '') =>
    (await teacher.agent.get(`${API}/teacher/quizzes/${id}/analytics${query}`)).body.data.analytics;
  const byPrompt = ({ questions }, prompt) => questions.find((item) => item.prompt === prompt);

  it('analyzes the first attempt of each student, hardest question first', async () => {
    const quizId = await publish(QUESTIONS.slice(0, 2));
    await take(ana, quizId, ['a', ' Three ']);
    await take(ana, quizId, ['b', 'two']);
    await take(ben, quizId, ['b', null]);

    const analytics = await quizAnalytics(quizId);
    expect(analytics).toMatchObject({
      quiz: { id: quizId, title: 'Quiz' },
      studentCount: 2,
      scoredCount: 2,
      averagePercentage: 33.34,
      medianSeconds: expect.any(Number),
    });
    expect(analytics.distribution.map(({ count }) => count)).toEqual([1, 0, 0, 1, 0]);
    expect(analytics.questions.map(({ prompt }) => prompt)).toEqual(['Two?', 'Pick A']);
    expect(byPrompt(analytics, 'Pick A')).toMatchObject({
      askedCount: 2,
      answeredCount: 2,
      correctCount: 1,
      averageScore: 50,
      options: [
        { id: 'a', text: 'A', isCorrect: true, count: 1 },
        { id: 'b', text: 'B', isCorrect: false, count: 1 },
      ],
    });
    expect(byPrompt(analytics, 'Two?')).toMatchObject({
      answeredCount: 1,
      averageScore: 0,
      options: [],
      wrongAnswers: [{ text: 'three', count: 1 }],
    });
  });

  it('leaves ungraded essays out of the scores until they are graded', async () => {
    const quizId = await publish(QUESTIONS);
    const attempt = await take(ana, quizId, ['a', 'two', 'Because']);
    const before = await quizAnalytics(quizId);
    expect(before).toMatchObject({ studentCount: 1, scoredCount: 0, averagePercentage: null });
    expect(byPrompt(before, 'Why?')).toMatchObject({ answeredCount: 1, averageScore: null });

    await teacher.agent
      .post(`${API}/teacher/results/${attempt.id}/grades`)
      .send({ grades: [{ questionId: attempt.questions[2].id, points: 0 }] });
    const after = await quizAnalytics(quizId);
    expect(after.averagePercentage).toBe(75);
    expect(byPrompt(after, 'Why?').averageScore).toBe(0);
  });

  it('can be limited to a class of the requester', async () => {
    const quizId = await publish(QUESTIONS.slice(0, 1));
    await take(ana, quizId, ['a']);
    await take(ben, quizId, ['b']);
    const mine = await Class.create({
      name: 'Mine',
      teacherId: teacher.user._id,
      studentIds: [ana.user._id],
    });
    const other = await Class.create({ name: 'Other', teacherId: otherTeacher.user._id });
    expect(await quizAnalytics(quizId, `?classId=${mine.id}`)).toMatchObject({
      studentCount: 1,
      averagePercentage: 100,
    });
    const url = `${API}/teacher/quizzes/${quizId}/analytics`;
    expect((await teacher.agent.get(`${url}?classId=${other.id}`)).status).toBe(404);
    expect((await teacher.agent.get(`${url}?classId=x`)).status).toBe(400);
  });

  it('is empty before anyone finishes, also while an attempt runs', async () => {
    const quizId = await publish(QUESTIONS);
    await ana.agent.post(`${API}/quizzes/${quizId}/attempts`);
    expect(await quizAnalytics(quizId)).toMatchObject({
      studentCount: 0,
      averagePercentage: null,
      medianSeconds: null,
      questions: [],
    });
  });

  it('summarizes a class by student and quiz, and points out who needs attention', async () => {
    const carla = await signInAs(app, { firstName: 'Carla', lastName: 'Santos' });
    const item = await Class.create({
      name: 'Grade 7',
      teacherId: teacher.user._id,
      studentIds: [ana, ben, carla].map(({ user }) => user._id),
    });
    const first = await publish(QUESTIONS.slice(0, 1), 'First');
    await publish(QUESTIONS.slice(0, 1), 'Second');
    await take(ana, first, ['b']);
    await take(ana, first, ['a']);
    await take(ben, first, ['b']);

    const url = `${API}/teacher/classes/${item.id}/analytics`;
    const { analytics } = (await teacher.agent.get(url)).body.data;
    expect(analytics).toMatchObject({ quizCount: 2, averagePercentage: 50 });
    expect(analytics.students).toMatchObject([
      { name: 'Ana Cruz', takenCount: 1, passedCount: 1, averagePercentage: 100, attention: null },
      { name: 'Ben Diaz', takenCount: 1, passedCount: 0, attention: 'low_scores' },
      { name: 'Carla Santos', takenCount: 0, averagePercentage: null, attention: 'not_started' },
    ]);
    expect(analytics.students[0].lastActivityAt).toEqual(expect.any(String));
    expect(analytics.students[2].lastActivityAt).toBeNull();
    expect(analytics.quizzes).toMatchObject([
      { title: 'First', takenCount: 2, passedCount: 1, averagePercentage: 50 },
      { title: 'Second', takenCount: 0, averagePercentage: null },
    ]);
    expect(JSON.stringify(analytics)).not.toContain('@');

    expect((await admin.agent.get(url)).status).toBe(200);
    expect((await otherTeacher.agent.get(url)).status).toBe(404);
    expect((await ana.agent.get(url)).status).toBe(403);

    // A lesson for another class is not counted.
    const other = await Class.create({ name: 'Other', teacherId: teacher.user._id });
    await Lesson.updateOne({ _id: lesson._id }, { classIds: [other._id] });
    expect((await teacher.agent.get(url)).body.data.analytics).toMatchObject({
      quizCount: 0,
      quizzes: [],
    });
  });

  it('is for the owner of the quiz and admins', async () => {
    const quizId = await publish(QUESTIONS);
    const url = `${API}/teacher/quizzes/${quizId}/analytics`;
    expect((await admin.agent.get(url)).status).toBe(200);
    expect((await otherTeacher.agent.get(url)).status).toBe(404);
    expect((await ana.agent.get(url)).status).toBe(403);
    expect(await Attempt.countDocuments()).toBe(0);
  });
});
