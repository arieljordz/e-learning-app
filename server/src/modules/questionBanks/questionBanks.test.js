import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { signInAs, useTestDatabase } from '../../test/helpers.js';
import { AuditLog } from '../audit/auditLog.model.js';
import { Lesson } from '../lessons/lesson.model.js';
import { Quiz } from '../quizzes/quiz.model.js';
import { Subject } from '../subjects/subject.model.js';

const app = createApp();
const API = '/api/v1';
const URL = `${API}/question-banks`;
const question = (n = 1, fields = {}) => ({
  type: 'true_false',
  prompt: `SECRET ${n}`,
  correctOptionId: 'true',
  points: 1,
  ...fields,
});
const many = (count, fields) =>
  Array.from({ length: count }, (_, index) => question(index + 1, fields));

let teacher;
let otherTeacher;
let admin;
let student;

const signInEveryone = async () => {
  [teacher, otherTeacher, admin, student] = await Promise.all([
    signInAs(app, { role: 'teacher' }),
    signInAs(app, { role: 'teacher' }),
    signInAs(app, { role: 'admin' }),
    signInAs(app),
  ]);
};

describe('question banks', () => {
  useTestDatabase();
  beforeEach(signInEveryone);

  const create = async (fields = {}, who = teacher) => {
    const res = await who.agent.post(URL).send({ title: 'Plants', ...fields });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.data.questionBank;
  };

  it('creates, lists without questions, and reads a bank', async () => {
    const bank = await create({ questions: many(2), description: 'Grade 7' });
    expect(bank).toMatchObject({
      title: 'Plants',
      description: 'Grade 7',
      questionCount: 2,
      isArchived: false,
      teacher: { id: teacher.user.id },
      questions: [{ prompt: 'SECRET 1', correctOptionId: 'true' }, { prompt: 'SECRET 2' }],
    });
    const list = await teacher.agent.get(`${URL}?q=plan`);
    expect(list.body.data.items).toMatchObject([{ id: bank.id, questionCount: 2 }]);
    expect(list.text).not.toContain('SECRET');
    expect((await teacher.agent.get(`${URL}/${bank.id}`)).body.data.questionBank).toEqual(bank);
  });

  it('keeps the ids of questions it has, and logs no content', async () => {
    const bank = await create({ questions: many(2) });
    const [first, second] = bank.questions;
    const kept = question(2, { id: second.id });
    const res = await teacher.agent
      .patch(`${URL}/${bank.id}`)
      .send({ questions: [kept, question(3, { id: 'f'.repeat(24) })] });
    const ids = res.body.data.questionBank.questions.map(({ id }) => id);
    expect(ids[0]).toBe(second.id);
    expect([first.id, second.id, 'f'.repeat(24)]).not.toContain(ids[1]);
    const logs = await AuditLog.find({ targetType: 'question_bank' }).lean();
    expect(logs.map(({ action }) => action).sort()).toEqual([
      'question_bank.created',
      'question_bank.updated',
    ]);
    expect(JSON.stringify(logs)).not.toContain('SECRET');
  });

  it('is private to its teacher and admins', async () => {
    const { id } = await create();
    for (const [who, status] of [
      [otherTeacher, 404],
      [student, 403],
    ]) {
      expect((await who.agent.get(`${URL}/${id}`)).status).toBe(status);
      expect((await who.agent.patch(`${URL}/${id}`).send({ title: 'X' })).status).toBe(status);
      expect((await who.agent.delete(`${URL}/${id}`)).status).toBe(status);
    }
    expect((await request(app).get(URL)).status).toBe(401);
    expect((await otherTeacher.agent.get(URL)).body.data.items).toEqual([]);
    expect((await admin.agent.get(URL)).body.data.items).toHaveLength(1);
  });

  it('archives and restores', async () => {
    const { id } = await create();
    expect((await teacher.agent.delete(`${URL}/${id}`)).body.data.questionBank.isArchived).toBe(
      true,
    );
    expect((await teacher.agent.get(URL)).body.data.items).toEqual([]);
    expect((await teacher.agent.get(`${URL}?status=archived`)).body.data.items).toHaveLength(1);
    const edit = await teacher.agent.patch(`${URL}/${id}`).send({ title: 'X' });
    expect([edit.status, edit.body.error.code]).toEqual([409, 'QUESTION_BANK_ARCHIVED']);
    await teacher.agent.post(`${URL}/${id}/restore`);
    expect((await teacher.agent.get(URL)).body.data.items).toHaveLength(1);
  });

  it('validates questions like a quiz, with room for 300', async () => {
    await create({ questions: many(300) });
    const post = (body) => teacher.agent.post(URL).send(body);
    expect((await post({ title: 'X', questions: many(301) })).status).toBe(400);
    expect((await post({ title: ' ' })).status).toBe(400);
    expect((await post({ title: 'X', teacherId: otherTeacher.user.id })).status).toBe(400);
    const bad = await post({ title: 'X', questions: [question(1, { correctOptionId: 'maybe' })] });
    expect(bad.body.error.details[0].path).toBe('questions.0.correctOptionId');
  });
});

describe('random selection of questions', () => {
  useTestDatabase();
  let lesson;

  beforeEach(async () => {
    await signInEveryone();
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

  const create = (fields) =>
    teacher.agent
      .post(`${API}/lessons/${lesson.id}/quizzes`)
      .send({ title: 'Quiz', durationSeconds: 300, maxAttempts: 20, ...fields });

  it('asks some of the questions, in the order of the quiz', async () => {
    const created = await create({ questions: many(30, { points: 2 }), questionsPerAttempt: 5 });
    const { id, ...quiz } = created.body.data.quiz;
    expect(quiz).toMatchObject({
      questionCount: 5,
      totalPoints: 10,
      questionPoolSize: 30,
      questionsPerAttempt: 5,
    });
    await teacher.agent.post(`${API}/quizzes/${id}/publish`);
    const seen = await student.agent.get(`${API}/quizzes/${id}`);
    expect(seen.body.data.quiz).toMatchObject({ questionCount: 5, totalPoints: 10 });
    expect(seen.body.data.quiz).not.toHaveProperty('questionPoolSize');

    const selections = new Set();
    for (let round = 0; round < 4; round += 1) {
      const res = await student.agent.post(`${API}/quizzes/${id}/attempts`);
      const { attempt } = res.body.data;
      const numbers = attempt.questions.map(({ prompt }) => Number(prompt.split(' ')[1]));
      expect(new Set(numbers).size).toBe(5);
      expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
      selections.add(numbers.join());
      // Reloading keeps the selection.
      const again = await student.agent.get(`${API}/attempts/${attempt.id}`);
      expect(again.body.data.attempt.questions).toEqual(attempt.questions);
      const done = await student.agent.post(`${API}/attempts/${attempt.id}/submit`);
      expect(done.body.data.attempt.result).toMatchObject({ totalPoints: 10, questionCount: 5 });
    }
    // The same 5 of 30 four times has a chance of about 1 in 10^15.
    expect(selections.size).toBeGreaterThan(1);
  });

  it('needs enough questions worth the same points', async () => {
    const few = await create({ questions: many(2), questionsPerAttempt: 3 });
    expect([few.status, few.body.error.details[0].path]).toEqual([400, 'questionsPerAttempt']);
    const questions = [question(1), question(2, { points: 5 }), question(3)];
    expect((await create({ questions, questionsPerAttempt: 2 })).status).toBe(400);
    expect((await create({ questions: many(3), questionsPerAttempt: 0 })).status).toBe(400);

    const { id } = (await create({ questions: many(3), questionsPerAttempt: 2 })).body.data.quiz;
    const patch = (body) => teacher.agent.patch(`${API}/quizzes/${id}`).send(body);
    expect((await patch({ questions: many(1) })).status).toBe(400);
    const all = await patch({ questions: many(1), questionsPerAttempt: null });
    expect(all.body.data.quiz).toMatchObject({ questionCount: 1, questionsPerAttempt: null });
  });

  it('works with quizzes from before this setting', async () => {
    const { id } = (await create({ questions: many(2) })).body.data.quiz;
    await Quiz.collection.updateOne({}, { $unset: { questionsPerAttempt: '' } });
    const res = await teacher.agent.get(`${API}/quizzes/${id}`);
    expect(res.body.data.quiz).toMatchObject({ questionCount: 2, questionsPerAttempt: null });
  });
});
