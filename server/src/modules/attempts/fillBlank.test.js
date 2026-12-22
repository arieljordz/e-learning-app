import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { signInAs, useTestDatabase } from '../../test/helpers.js';
import { AuditLog } from '../audit/auditLog.model.js';
import { Lesson } from '../lessons/lesson.model.js';
import { Subject } from '../subjects/subject.model.js';
import { Attempt } from './attempt.model.js';

const app = createApp();
const ANSWER_KEY = /acceptedAnswers|correctOptionId|isCorrect|explanation|Chlorophyll|SECRET/i;

const blank = (overrides = {}) => ({
  type: 'fill_blank',
  prompt: 'Leaves are green because of ___.',
  acceptedAnswers: ['Chlorophyll', 'the "green" pigment'],
  points: 2,
  explanation: 'SECRET',
  ...overrides,
});
const trueFalse = {
  type: 'true_false',
  prompt: 'The sun is a star.',
  correctOptionId: 'true',
  points: 1,
};

describe('fill-in-the-blank questions', () => {
  useTestDatabase();

  let teacher;
  let student;
  let lessonId;

  beforeEach(async () => {
    [teacher, student] = await Promise.all([
      signInAs(app, { role: 'teacher' }),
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
    lessonId = lesson.id;
  });

  const create = (questions) =>
    teacher.agent.post(`/api/v1/lessons/${lessonId}/quizzes`).send({
      title: 'Plants quiz',
      durationSeconds: 300,
      showAnswersAfterSubmit: true,
      questions,
    });

  describe('writing', () => {
    it('stores accepted answers and keeps them out of lists and the audit log', async () => {
      const res = await create([blank()]);
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      const { quiz } = res.body.data;
      expect(quiz.questions[0]).toEqual({ ...blank(), id: expect.any(String), options: [] });

      const url = `/api/v1/quizzes/${quiz.id}`;
      const { id } = quiz.questions[0];
      const edited = await teacher.agent
        .patch(url)
        .send({ questions: [blank({ id, acceptedAnswers: ['  Chlorophyll A '] })] });
      expect(edited.body.data.quiz.questions[0]).toMatchObject({
        id,
        acceptedAnswers: ['Chlorophyll A'],
      });

      expect((await teacher.agent.get('/api/v1/quizzes')).text).not.toMatch(ANSWER_KEY);
      expect(JSON.stringify(await AuditLog.find().lean())).not.toMatch(ANSWER_KEY);
    });

    it.each([
      ['no accepted answers', { acceptedAnswers: [] }, 'acceptedAnswers'],
      ['missing accepted answers', { acceptedAnswers: undefined }, 'acceptedAnswers'],
      ['a blank accepted answer', { acceptedAnswers: ['a', ' '] }, 'acceptedAnswers.1'],
      ['a repeated accepted answer', { acceptedAnswers: ['a  b', 'A b'] }, 'acceptedAnswers.1'],
      ['a too long accepted answer', { acceptedAnswers: ['a'.repeat(201)] }, 'acceptedAnswers.0'],
      ['too many accepted answers', { acceptedAnswers: [...'abcdefghijk'] }, 'acceptedAnswers'],
      ['a correct option', { correctOptionId: 'a' }, ''],
    ])('rejects %s', async (_name, overrides, path) => {
      const res = await create([blank(overrides)]);
      expect(res.status).toBe(400);
      const prefix = `questions.0${path && `.${path}`}`;
      expect(res.body.error.details.map((detail) => detail.path)).toContain(prefix);
    });

    it('rejects accepted answers on other question types', async () => {
      expect((await create([{ ...trueFalse, acceptedAnswers: ['x'] }])).status).toBe(400);
    });
  });

  describe('taking', () => {
    let id;
    let q1;
    let q2;
    let started;

    beforeEach(async () => {
      const { quiz } = (await create([blank(), trueFalse])).body.data;
      expect((await teacher.agent.post(`/api/v1/quizzes/${quiz.id}/publish`)).status).toBe(200);
      started = await student.agent.post(`/api/v1/quizzes/${quiz.id}/attempts`);
      id = started.body.data.attempt.id;
      [q1, q2] = started.body.data.attempt.questions.map((question) => question.id);
    });

    const save = (...answers) =>
      student.agent.put(`/api/v1/attempts/${id}/answers`).send({ answers });
    const type = (text, clientSeq = 1) => save({ questionId: q1, text, clientSeq });
    const submit = async () =>
      (await student.agent.post(`/api/v1/attempts/${id}/submit`)).body.data.attempt;
    const review = async (who) =>
      (await who.agent.get(`/api/v1/attempts/${id}/result`)).body.data.attempt.review;

    it('never sends the accepted answers while the quiz is running', async () => {
      const responses = [
        started,
        await type('chlorophyl'),
        await student.agent.get(`/api/v1/attempts/${id}`),
      ];
      for (const res of responses) expect(res.text).not.toMatch(ANSWER_KEY);
      expect(started.body.data.attempt.questions[0]).toEqual({
        id: q1,
        type: 'fill_blank',
        prompt: blank().prompt,
        options: [],
        points: 2,
      });
      // The key is stored for grading later.
      const stored = await Attempt.findById(id).lean();
      expect(stored.questionSnapshot[0].acceptedAnswers).toEqual(blank().acceptedAnswers);
    });

    it('saves typed text as written, restores it, and ignores late saves', async () => {
      const answer = { questionId: q1, text: ' Chloro ', clientSeq: 5 };
      expect((await save(answer)).body.data.answers).toEqual([answer]);
      expect((await type('older', 4)).body.data.answers).toEqual([answer]);
      const read = await student.agent.get(`/api/v1/attempts/${id}`);
      expect(read.body.data.attempt.answers).toEqual([answer]);
    });

    it('rejects answers that do not fit the question type', async () => {
      const bad = [
        { questionId: q1, selectedOptionId: 'true', clientSeq: 1 },
        { questionId: q2, text: 'true', clientSeq: 1 },
        { questionId: q1, text: 'x', selectedOptionId: 'true', clientSeq: 1 },
        { questionId: q1, clientSeq: 1 },
        { questionId: q1, text: 'x'.repeat(201), clientSeq: 1 },
        { questionId: q1, text: { $ne: '' }, clientSeq: 1 },
      ];
      for (const answer of bad) {
        expect((await save(answer)).status, JSON.stringify(answer)).toBe(400);
      }
      expect((await Attempt.findById(id).lean()).answers).toEqual([]);
    });

    it('grades a match and shows the answers afterwards', async () => {
      await save(
        { questionId: q1, text: '  CHLOROPHYLL ', clientSeq: 1 },
        { questionId: q2, selectedOptionId: 'false', clientSeq: 1 },
      );
      expect((await submit()).result).toMatchObject({
        earnedPoints: 2,
        totalPoints: 3,
        correctCount: 1,
        answeredCount: 2,
      });
      for (const who of [student, teacher]) {
        const [first, second] = await review(who);
        expect(first).toEqual({
          id: q1,
          type: 'fill_blank',
          prompt: blank().prompt,
          options: [],
          points: 2,
          earnedPoints: 2,
          text: '  CHLOROPHYLL ',
          acceptedAnswers: blank().acceptedAnswers,
          isCorrect: true,
          explanation: 'SECRET',
        });
        expect(second).toMatchObject({ selectedOptionId: 'false', correctOptionId: 'true' });
      }
    });

    it('counts a cleared answer as unanswered', async () => {
      await type('Chlorophyll', 1);
      await type('  ', 2);
      expect((await submit()).result).toMatchObject({ earnedPoints: 0, answeredCount: 0 });
      expect((await review(teacher))[0]).toMatchObject({ isCorrect: false, earnedPoints: 0 });
    });

    it('shows an untouched question as empty', async () => {
      await submit();
      expect((await review(teacher))[0]).toMatchObject({ text: '', isCorrect: false });
    });
  });
});
