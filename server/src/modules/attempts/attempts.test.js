import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { signInAs, useTestDatabase } from '../../test/helpers.js';
import { Lesson } from '../lessons/lesson.model.js';
import { Quiz } from '../quizzes/quiz.model.js';
import { Subject } from '../subjects/subject.model.js';
import { env } from '../../config/env.js';
import { Attempt } from './attempt.model.js';
import { sweepOverdue } from './finalize.js';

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
  const expire = (id) => Attempt.updateOne({ _id: id }, { expiresAt: new Date(Date.now() - 5000) });

  it('starts with a server deadline and questions without answers', async () => {
    const res = await start().send({
      startedAt: '2000-01-01',
      expiresAt: '2100-01-01',
      score: 100,
    });

    expect(res.status).toBe(201);
    const { attempt } = res.body.data;
    expect(attempt).toEqual({
      hasCertificate: false,
      id: expect.any(String),
      quiz: { id: quiz.id, title: 'Plants quiz' },
      attemptNumber: 1,
      status: 'in_progress',
      startedAt: expect.any(String),
      expiresAt: expect.any(String),
      submittedAt: null,
      result: null,
      answers: [],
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

  describe('saving and submitting', () => {
    let id;
    let q1;

    beforeEach(async () => {
      await Quiz.updateOne(
        { _id: quiz._id },
        {
          $push: {
            questions: {
              type: 'true_false',
              prompt: 'Sure?',
              options: [
                { id: 'true', text: 'True' },
                { id: 'false', text: 'False' },
              ],
              correctOptionId: 'true',
              points: 1,
            },
          },
        },
      );
      const { attempt } = (await start()).body.data;
      id = attempt.id;
      q1 = attempt.questions[0].id;
    });

    const answer = (selectedOptionId, clientSeq, questionId = q1) => ({
      questionId,
      selectedOptionId,
      clientSeq,
    });
    const save = (answers, who = student) =>
      who.agent.put(`${URL}/${id}/answers`).send({ answers: [answers].flat() });
    const submit = (who = student) => who.agent.post(`${URL}/${id}/submit`);
    const read = async () => (await student.agent.get(`${URL}/${id}`)).body.data.attempt;
    const setDeadline = (msFromNow) =>
      Attempt.updateOne({ _id: id }, { expiresAt: new Date(Date.now() + msFromNow) });

    it('saves answers and restores them after a refresh', async () => {
      const res = await save(answer('b', 1));
      expect(res.status).toBe(200);
      expect(res.body.data.answers).toEqual([answer('b', 1)]);
      expect((await read()).answers).toEqual([answer('b', 1)]);
    });

    it('ignores late and repeated saves', async () => {
      await save(answer('a', 5));
      expect((await save(answer('b', 4))).body.data.answers).toEqual([answer('a', 5)]);
      expect((await save(answer('b', 5))).body.data.answers).toEqual([answer('a', 5)]);
      expect((await save(answer('b', 6))).body.data.answers).toEqual([answer('b', 6)]);
    });

    it('loses nothing when saves arrive at the same time', async () => {
      const q2 = (await read()).questions[1].id;
      const responses = await Promise.all([
        save(answer('a', 1)),
        save(answer('b', 3)),
        save(answer('a', 2)),
        save(answer('true', 1, q2)),
      ]);
      expect(responses.map((res) => res.status)).toEqual([200, 200, 200, 200]);
      const { answers } = await read();
      expect(answers).toHaveLength(2);
      expect(answers).toEqual(expect.arrayContaining([answer('b', 3), answer('true', 1, q2)]));
    });

    it('rejects unknown questions and options, and forged grading fields', async () => {
      const bodies = [
        { answers: [answer('z', 1)] },
        { answers: [answer('a', 1, 'f'.repeat(24))] },
        { answers: [{ ...answer('a', 1), isCorrect: true }] },
        { answers: [answer('a', 1)], score: 100 },
        { answers: [answer('a', 0)] },
        { answers: [] },
        {},
      ];
      for (const body of bodies) {
        const res = await student.agent.put(`${URL}/${id}/answers`).send(body);
        expect(res.status, JSON.stringify(body)).toBe(400);
      }
      expect((await read()).answers).toEqual([]);
    });

    it('grades on the server and ignores a forged score', async () => {
      await save(answer('a', 1));
      const res = await submit().send({ score: 3, result: { percentage: 100 }, passed: true });
      expect(res.status).toBe(200);
      expect(res.body.data.attempt).toMatchObject({
        status: 'submitted',
        submittedAt: expect.any(String),
        questions: [],
        answers: [],
        result: {
          earnedPoints: 2,
          totalPoints: 3,
          percentage: 66.67,
          passed: true,
          correctCount: 1,
          answeredCount: 1,
          questionCount: 2,
        },
      });
      expect(res.text).not.toMatch(ANSWER_KEY);
    });

    it('finalizes once, even for simultaneous submits', async () => {
      await save(answer('a', 1));
      const responses = await Promise.all([submit(), submit(), submit()]);
      const later = await submit();
      const attempts = [...responses, later].map((res) => res.body.data.attempt);
      expect(new Set(attempts.map((attempt) => attempt.submittedAt)).size).toBe(1);
      expect(attempts.every((attempt) => attempt.result.earnedPoints === 2)).toBe(true);

      const late = await save(answer('b', 9));
      expect([late.status, late.body.error.code]).toEqual([409, 'ATTEMPT_CLOSED']);
      expect((await read()).result.earnedPoints).toBe(2);
    });

    it('grades every answer it accepted while being submitted', async () => {
      const [saved, submitted] = await Promise.all([save(answer('a', 1)), submit()]);
      const { earnedPoints } = submitted.body.data.attempt.result;
      expect(earnedPoints).toBe(saved.status === 200 ? 2 : 0);
    });

    it('refuses answers at the deadline but accepts a submit within the grace period', async () => {
      await save(answer('a', 1));
      await setDeadline(-100);
      expect((await save(answer('b', 2))).body.error.code).toBe('ATTEMPT_CLOSED');
      const { attempt } = (await submit()).body.data;
      expect(attempt).toMatchObject({ status: 'submitted', result: { earnedPoints: 2 } });
    });

    it('expires a late submit, grading the saved answers', async () => {
      await save(answer('a', 1));
      await setDeadline(-5000);
      expect((await submit()).body.data.attempt).toMatchObject({
        status: 'expired',
        submittedAt: null,
        result: { earnedPoints: 2 },
      });
    });

    it('closes abandoned attempts in the background, leaving active ones alone', async () => {
      await save(answer('a', 1));
      await start(otherStudent);
      await setDeadline(-5000);
      expect(await sweepOverdue()).toBe(1);
      expect(await sweepOverdue()).toBe(0);
      expect(await Attempt.findById(id).lean()).toMatchObject({
        status: 'expired',
        result: { earnedPoints: 2, passed: true },
      });
      expect(await Attempt.countDocuments({ status: 'in_progress' })).toBe(1);
    });

    it('grades attempts that expired before grading existed', async () => {
      await Attempt.collection.updateOne(
        { _id: (await Attempt.findById(id))._id },
        {
          $set: { status: 'expired', expiresAt: new Date(0) },
          $unset: { result: '', answers: '' },
        },
      );
      expect((await read()).result).toMatchObject({ earnedPoints: 0, answeredCount: 0 });
    });

    it('keeps the result when the quiz changes later', async () => {
      await save(answer('a', 1));
      await submit();
      await Quiz.updateOne(
        { _id: quiz._id },
        { 'questions.0.correctOptionId': 'b', passingScorePercent: 100 },
      );
      expect((await read()).result).toMatchObject({ earnedPoints: 2, passed: true });
    });

    it("blocks other students and staff from someone's attempt", async () => {
      expect((await save(answer('a', 1), otherStudent)).status).toBe(404);
      expect((await submit(otherStudent)).status).toBe(404);
      expect((await submit(teacher)).status).toBe(403);
      expect((await request(app).post(`${URL}/${id}/submit`)).status).toBe(401);
      expect((await read()).status).toBe('in_progress');
    });
  });

  it('gives attempts their own rate limit, so a class can keep saving', async () => {
    const limited = createApp({ ...env, RATE_LIMIT_MAX: 1 });
    expect((await request(limited).get('/api/v1/lessons')).status).toBe(401);
    expect((await request(limited).get('/api/v1/lessons')).status).toBe(429);
    const statuses = [];
    for (let i = 0; i < 21; i += 1) statuses.push((await request(limited).get(URL)).status);
    expect(statuses.slice(0, 20).every((status) => status === 401)).toBe(true);
    expect(statuses[20]).toBe(429);
  });
});
