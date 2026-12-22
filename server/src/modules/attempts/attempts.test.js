import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { signInAs, useTestDatabase } from '../../test/helpers.js';
import { Lesson } from '../lessons/lesson.model.js';
import { Quiz } from '../quizzes/quiz.model.js';
import { Subject } from '../subjects/subject.model.js';
import { Attempt } from './attempt.model.js';

const app = createApp();
const URL = '/api/v1/attempts';
const ANSWER_KEY = /correctOptionId|explanation|SECRET/;

describe('attempts API', () => {
  useTestDatabase();

  let teacher;
  let student;
  let otherStudent;
  let lesson;
  let quiz;

  beforeEach(async () => {
    [teacher, student, otherStudent] = await Promise.all([
      signInAs(app, { role: 'teacher' }),
      signInAs(app, { role: 'student' }),
      signInAs(app, { role: 'student' }),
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
    quiz = await Quiz.create({
      lessonId: lesson._id,
      teacherId,
      title: 'Plants quiz',
      durationSeconds: 300,
      passingScorePercent: 60,
      maxAttempts: 2,
      status: 'published',
      questions: [
        {
          type: 'multiple_choice',
          prompt: 'Pick one',
          options: [
            { id: 'a', text: 'A' },
            { id: 'b', text: 'B' },
          ],
          correctOptionId: 'a',
          points: 2,
          explanation: 'SECRET',
        },
      ],
    });
  });

  const start = (who = student) => who.agent.post(`/api/v1/quizzes/${quiz.id}/attempts`);
  const expire = (id) => Attempt.updateOne({ _id: id }, { expiresAt: new Date(Date.now() - 1) });

  it('starts with a server deadline and questions without answers', async () => {
    const res = await start().send({
      startedAt: '2000-01-01',
      expiresAt: '2100-01-01',
      score: 100,
    });

    expect(res.status).toBe(201);
    const { attempt } = res.body.data;
    expect(attempt).toEqual({
      id: expect.any(String),
      quiz: { id: quiz.id, title: 'Plants quiz' },
      attemptNumber: 1,
      status: 'in_progress',
      startedAt: expect.any(String),
      expiresAt: expect.any(String),
      submittedAt: null,
      serverTime: expect.any(String),
      questions: [
        {
          id: quiz.questions[0].id,
          type: 'multiple_choice',
          prompt: 'Pick one',
          options: [
            { id: 'a', text: 'A' },
            { id: 'b', text: 'B' },
          ],
          points: 2,
        },
      ],
    });
    expect(Math.abs(Date.now() - Date.parse(attempt.startedAt))).toBeLessThan(10_000);
    expect(Date.parse(attempt.expiresAt) - Date.parse(attempt.startedAt)).toBe(300_000);
    expect(res.text).not.toMatch(ANSWER_KEY);
    // The key is stored for grading later.
    expect((await Attempt.findById(attempt.id)).questionSnapshot[0].correctOptionId).toBe('a');
  });

  it('resumes instead of restarting, so the deadline never moves', async () => {
    const first = (await start()).body.data.attempt;
    const again = await start();
    expect(again.status).toBe(200);
    expect(again.body.data.attempt).toMatchObject({ id: first.id, expiresAt: first.expiresAt });

    const read = await student.agent.get(`${URL}/${first.id}`);
    expect(read.body.data.attempt).toMatchObject({
      expiresAt: first.expiresAt,
      questions: first.questions,
    });
    expect(read.text).not.toMatch(ANSWER_KEY);
  });

  it('creates one attempt for simultaneous starts', async () => {
    const responses = await Promise.all([start(), start(), start(), start()]);
    expect(new Set(responses.map((res) => res.body.data?.attempt.id)).size).toBe(1);
    expect(responses.filter((res) => res.status === 201)).toHaveLength(1);
    expect(await Attempt.countDocuments()).toBe(1);
  });

  it('closes an overdue attempt, hides its questions, and enforces the attempt limit', async () => {
    const first = (await start()).body.data.attempt;
    await expire(first.id);
    const read = await student.agent.get(`${URL}/${first.id}`);
    expect(read.body.data.attempt).toMatchObject({ status: 'expired', questions: [] });

    const second = await start();
    expect(second.status).toBe(201);
    expect(second.body.data.attempt.attemptNumber).toBe(2);
    await expire(second.body.data.attempt.id);

    const third = await start();
    expect([third.status, third.body.error.code]).toEqual([409, 'NO_ATTEMPTS_LEFT']);
    // Limits are per student.
    expect((await start(otherStudent)).status).toBe(201);
  });

  it('keeps the original questions when the quiz is edited or unpublished', async () => {
    const { id } = (await start()).body.data.attempt;
    await Quiz.updateOne(
      { _id: quiz._id },
      { status: 'draft', title: 'Changed', 'questions.0.prompt': 'Changed' },
    );
    const { attempt } = (await student.agent.get(`${URL}/${id}`)).body.data;
    expect(attempt.quiz.title).toBe('Plants quiz');
    expect(attempt.questions[0].prompt).toBe('Pick one');
  });

  it('refuses quizzes that are not available', async () => {
    await Lesson.updateOne({ _id: lesson._id }, { status: 'draft' });
    expect((await start()).status).toBe(404);
    await Lesson.updateOne({ _id: lesson._id }, { status: 'published' });
    await Quiz.updateOne({ _id: quiz._id }, { status: 'draft' });
    expect((await start()).status).toBe(404);
    expect((await student.agent.post('/api/v1/quizzes/bad-id/attempts')).status).toBe(400);
    expect(await Attempt.countDocuments()).toBe(0);
  });

  it('is limited to students and to their own attempts', async () => {
    const { id } = (await start()).body.data.attempt;
    expect((await request(app).get(`${URL}/${id}`)).status).toBe(401);
    expect((await start(teacher)).status).toBe(403);
    expect((await teacher.agent.get(`${URL}/${id}`)).status).toBe(403);
    expect((await otherStudent.agent.get(`${URL}/${id}`)).status).toBe(404);
    expect((await otherStudent.agent.get(URL)).body.data.items).toEqual([]);
  });

  it('lists own attempts by quiz and status without questions', async () => {
    const first = (await start()).body.data.attempt;
    await expire(first.id);
    const second = (await start()).body.data.attempt;
    const ids = async (query) =>
      (await student.agent.get(`${URL}${query}`)).body.data.items.map((item) => item.id);

    expect(await ids(`?quizId=${quiz.id}`)).toEqual([second.id, first.id]);
    expect(await ids('?status=in_progress')).toEqual([second.id]);
    expect(await ids(`?quizId=${'f'.repeat(24)}`)).toEqual([]);
    const all = await student.agent.get(URL);
    expect(all.text).not.toMatch(/questions|Pick one|SECRET/);
    expect((await student.agent.get(`${URL}?studentId=${teacher.user.id}`)).status).toBe(400);
  });
});
