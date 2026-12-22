import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { signInAs, useTestDatabase } from '../../test/helpers.js';
import { Attempt } from '../attempts/attempt.model.js';
import { AuditLog } from '../audit/auditLog.model.js';
import { Lesson } from '../lessons/lesson.model.js';
import { Subject } from '../subjects/subject.model.js';

const app = createApp();
const API = '/api/v1';
const essay = (fields = {}) => ({
  type: 'essay',
  prompt: 'Why do plants need light?',
  points: 4,
  explanation: 'MODEL ANSWER',
  ...fields,
});
const trueFalse = {
  type: 'true_false',
  prompt: 'The sun is a star.',
  correctOptionId: 'true',
  points: 1,
};

describe('essay questions', () => {
  useTestDatabase();

  let teacher;
  let otherTeacher;
  let admin;
  let ana;
  let ben;
  let lessonId;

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
    const lesson = await Lesson.create({
      title: 'Plants',
      content: '<p>Text</p>',
      subjectId: subject._id,
      teacherId,
      status: 'published',
    });
    lessonId = lesson.id;
  });

  const create = (questions, settings = {}) =>
    teacher.agent
      .post(`${API}/lessons/${lessonId}/quizzes`)
      .send({ title: 'Plants quiz', durationSeconds: 300, maxAttempts: 5, questions, ...settings });

  async function publish(questions = [trueFalse, essay()], settings) {
    const res = await create(questions, settings);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const { id } = res.body.data.quiz;
    expect((await teacher.agent.post(`${API}/quizzes/${id}/publish`)).status).toBe(200);
    return id;
  }

  const start = async (quizId, who = ana) =>
    (await who.agent.post(`${API}/quizzes/${quizId}/attempts`)).body.data.attempt;
  const save = (attempt, answers, who = ana) =>
    who.agent.put(`${API}/attempts/${attempt.id}/answers`).send({ answers });
  const submit = async (attempt, who = ana) =>
    (await who.agent.post(`${API}/attempts/${attempt.id}/submit`)).body.data.attempt;

  /** Answer the true/false question right, write these essays, and submit. */
  async function take(quizId, texts = ['Because.'], who = ana) {
    const attempt = await start(quizId, who);
    const essays = attempt.questions.filter(({ type }) => type === 'essay');
    const choice = attempt.questions.find(({ type }) => type === 'true_false');
    const answers = texts.map((text, index) => ({
      questionId: essays[index].id,
      text,
      clientSeq: 1,
    }));
    if (choice) answers.push({ questionId: choice.id, selectedOptionId: 'true', clientSeq: 1 });
    expect((await save(attempt, answers, who)).status).toBe(200);
    return { finished: await submit(attempt, who), essayIds: essays.map(({ id }) => id) };
  }

  const grade = (id, grades, who = teacher) =>
    who.agent.post(`${API}/teacher/results/${id}/grades`).send({ grades });
  const resultOf = async (id, who) =>
    (await who.agent.get(`${API}/attempts/${id}/result`)).body.data.attempt;
  const summaryOf = async (quizId) =>
    (await teacher.agent.get(`${API}/teacher/quizzes/${quizId}/summary`)).body.data.summary;

  it('stores an essay without an answer key, and rejects one with a key', async () => {
    const res = await create([essay()]);
    expect(res.status).toBe(201);
    expect(res.body.data.quiz.questions[0]).toEqual({
      ...essay(),
      id: expect.any(String),
      options: [],
    });
    for (const extra of [{ correctOptionId: 'a' }, { acceptedAnswers: ['x'] }, { options: [] }]) {
      expect((await create([essay(extra)])).status).toBe(400);
    }
  });

  it('saves long answers with line breaks and hides the model answer while running', async () => {
    const attempt = await start(await publish([essay()]));
    const [{ id }] = attempt.questions;
    const text = `First.\n\n${'é'.repeat(4990)}`;
    const answer = { questionId: id, text, clientSeq: 1 };
    expect((await save(attempt, [answer])).body.data.answers).toEqual([answer]);
    expect((await save(attempt, [{ ...answer, text: 'x'.repeat(5001) }])).status).toBe(400);
    const wrongKind = { questionId: id, selectedOptionId: 'true', clientSeq: 2 };
    expect((await save(attempt, [wrongKind])).status).toBe(400);
    const read = await ana.agent.get(`${API}/attempts/${attempt.id}`);
    expect(read.body.data.attempt.answers).toEqual([answer]);
    expect(read.text).not.toContain('MODEL ANSWER');
  });

  it('accepts many long essays in one save', async () => {
    const attempt = await start(await publish(Array(30).fill(essay())));
    const answers = attempt.questions.map(({ id }) => ({
      questionId: id,
      text: 'x'.repeat(5000),
      clientSeq: 1,
    }));
    expect((await save(attempt, answers)).status).toBe(200);
  });

  it('has no score until the teacher grades it, then a final one', async () => {
    const quizId = await publish();
    const { finished, essayIds } = await take(quizId);
    expect(finished).toMatchObject({
      status: 'submitted',
      result: {
        earnedPoints: 1,
        totalPoints: 5,
        percentage: null,
        passed: null,
        needsGrading: true,
        answeredCount: 2,
      },
    });

    const res = await grade(finished.id, [
      { questionId: essayIds[0], points: 2, comment: ' Say more about energy. ' },
    ]);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data.attempt).toMatchObject({
      student: { name: 'Ana Cruz' },
      result: { earnedPoints: 3, percentage: 60, passed: true, needsGrading: false },
    });
    expect(res.body.data.attempt.review[1]).toEqual({
      id: essayIds[0],
      type: 'essay',
      prompt: essay().prompt,
      points: 4,
      earnedPoints: 2,
      text: 'Because.',
      comment: 'Say more about energy.',
      explanation: 'MODEL ANSWER',
    });

    const again = await grade(finished.id, [{ questionId: essayIds[0], points: 4 }]);
    expect([again.status, again.body.error.code]).toEqual([409, 'ALREADY_GRADED']);
    expect((await submit(finished)).result.percentage).toBe(60);
    const log = await AuditLog.find({ action: 'attempt.graded' }).lean();
    expect(log).toHaveLength(1);
    expect(log[0].metadata).toMatchObject({ title: 'Plants quiz', earnedPoints: 3 });
    expect(JSON.stringify(log)).not.toMatch(/Because|energy/);
  });

  it('keeps one grade when two arrive at the same time', async () => {
    const { finished, essayIds } = await take(await publish());
    const responses = await Promise.all(
      [0, 4].map((points) => grade(finished.id, [{ questionId: essayIds[0], points }])),
    );
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
    const winner = responses.find(({ status }) => status === 200).body.data.attempt.result;
    expect((await resultOf(finished.id, teacher)).result).toEqual(winner);
  });

  it('needs no grading when no essay was written', async () => {
    const quizId = await publish();
    const { finished, essayIds } = await take(quizId, [' \n ']);
    expect(finished.result).toMatchObject({ percentage: 20, passed: false, needsGrading: false });
    expect((await grade(finished.id, [{ questionId: essayIds[0], points: 4 }])).status).toBe(409);
  });

  it('waits for a grade when time ran out too', async () => {
    const attempt = await start(await publish([essay()]));
    const [{ id }] = attempt.questions;
    await save(attempt, [{ questionId: id, text: 'Half a thou', clientSeq: 1 }]);
    const early = await grade(attempt.id, [{ questionId: id, points: 1 }]);
    expect(early.body.error.code).toBe('ATTEMPT_IN_PROGRESS');
    await Attempt.updateOne({ _id: attempt.id }, { expiresAt: new Date(Date.now() - 5000) });
    expect(await resultOf(attempt.id, teacher)).toMatchObject({
      status: 'expired',
      result: { needsGrading: true },
    });
    expect((await grade(attempt.id, [{ questionId: id, points: 1 }])).status).toBe(200);
  });

  it('rejects incomplete, foreign, or impossible grades', async () => {
    const quizId = await publish([trueFalse, essay(), essay(), essay()]);
    // The third essay is left empty, so it can't be graded.
    const { finished, essayIds } = await take(quizId, ['One', 'Two']);
    const choiceId = (await resultOf(finished.id, teacher)).review[0].id;
    const [a, b, empty] = essayIds.map((questionId) => ({ questionId, points: 1 }));
    const bad = [
      [],
      [a],
      [a, a],
      [a, b, empty],
      [a, b, { questionId: choiceId, points: 1 }],
      [a, { ...b, points: 5 }],
      [a, { ...b, points: -1 }],
      [a, { ...b, points: 1.5 }],
      [a, { ...b, comment: 'x'.repeat(2001) }],
      [a, { ...b, percentage: 100 }],
    ];
    for (const grades of bad) {
      expect((await grade(finished.id, grades)).status, JSON.stringify(grades)).toBe(400);
    }
    expect((await resultOf(finished.id, teacher)).result.needsGrading).toBe(true);
    expect((await grade(finished.id, [b, a])).status).toBe(200);
  });

  it("can be graded only by the quiz's teacher or an admin", async () => {
    const { finished, essayIds } = await take(await publish());
    const grades = [{ questionId: essayIds[0], points: 1 }];
    const url = `${API}/teacher/results/${finished.id}/grades`;
    expect((await request(app).post(url).send({ grades })).status).toBe(401);
    expect((await grade(finished.id, grades, ana)).status).toBe(403);
    expect((await grade(finished.id, grades, otherTeacher)).status).toBe(404);
    expect((await grade(finished.id, grades, admin)).status).toBe(200);
  });

  it('shows students their comments even when answers stay hidden', async () => {
    const { finished, essayIds } = await take(await publish());
    const before = await resultOf(finished.id, ana);
    expect(before).toMatchObject({ review: null, essays: [{ text: 'Because.' }] });
    expect(before.essays[0]).toMatchObject({ earnedPoints: null, comment: '' });

    await grade(finished.id, [{ questionId: essayIds[0], points: 3, comment: 'Good.' }]);
    const after = await resultOf(finished.id, ana);
    expect(after.essays).toEqual([
      {
        id: essayIds[0],
        type: 'essay',
        prompt: essay().prompt,
        points: 4,
        earnedPoints: 3,
        text: 'Because.',
        comment: 'Good.',
      },
    ]);
    expect(JSON.stringify(after)).not.toMatch(/MODEL ANSWER|correctOptionId/);
    expect((await ben.agent.get(`${API}/attempts/${finished.id}/result`)).status).toBe(404);
  });

  it('includes the model answer when the quiz shows answers', async () => {
    const quizId = await publish(undefined, { showAnswersAfterSubmit: true });
    const { finished } = await take(quizId);
    const { review, essays } = await resultOf(finished.id, ana);
    expect(review[1]).toMatchObject({ earnedPoints: null, explanation: 'MODEL ANSWER' });
    expect(essays).toEqual([]);
  });

  it('filters by grading state and leaves ungraded attempts out of the scores', async () => {
    const quizId = await publish();
    const waiting = (await take(quizId)).finished;
    const { finished, essayIds } = await take(quizId, ['Light is energy.'], ben);
    await grade(finished.id, [{ questionId: essayIds[0], points: 4 }]);
    // A result stored before essays existed.
    await Attempt.collection.updateOne(
      { 'result.needsGrading': false },
      { $unset: { 'result.needsGrading': '' } },
    );

    const idsFor = async (query) =>
      (await teacher.agent.get(`${API}/teacher/results`).query(query)).body.data.items.map(
        ({ id }) => id,
      );
    expect(await idsFor({ needsGrading: 'true' })).toEqual([waiting.id]);
    expect(await idsFor({ needsGrading: 'false' })).toEqual([finished.id]);
    expect(await idsFor({ passed: 'false' })).toEqual([]);
    expect(await idsFor({ passed: 'true' })).toEqual([finished.id]);
    expect(await idsFor({})).toHaveLength(2);

    expect(await summaryOf(quizId)).toMatchObject({
      studentCount: 2,
      passedStudentCount: 1,
      finishedCount: 2,
      needsGradingCount: 1,
      averagePercentage: 100,
      lowestPercentage: 100,
    });
  });

  it('has no average while everything waits for grades', async () => {
    const quizId = await publish();
    await take(quizId);
    expect(await summaryOf(quizId)).toMatchObject({
      finishedCount: 1,
      needsGradingCount: 1,
      averagePercentage: null,
      highestPercentage: null,
    });
  });
});
