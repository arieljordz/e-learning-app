import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { signInAs, useTestDatabase } from '../../test/helpers.js';
import { Attempt } from '../attempts/attempt.model.js';
import { Lesson } from '../lessons/lesson.model.js';
import { Quiz } from '../quizzes/quiz.model.js';
import { Subject } from '../subjects/subject.model.js';

const app = createApp();
const RESULTS = '/api/v1/teacher/results';
const ANSWER_KEY = /correctOptionId|isCorrect|explanation|BECAUSE/;

const question = (prompt, points) => ({
  type: 'multiple_choice',
  prompt,
  options: [
    { id: 'a', text: 'A' },
    { id: 'b', text: 'B' },
  ],
  correctOptionId: 'a',
  points,
  explanation: 'BECAUSE',
});

describe('results and reports API', () => {
  useTestDatabase();

  let teacher;
  let otherTeacher;
  let admin;
  let ana;
  let ben;
  let lesson;
  let quiz;

  beforeEach(async () => {
    [teacher, otherTeacher, admin, ana, ben] = await Promise.all([
      signInAs(app, { role: 'teacher' }),
      signInAs(app, { role: 'teacher' }),
      signInAs(app, { role: 'admin' }),
      signInAs(app, { firstName: 'Ana', lastName: 'Cruz' }),
      signInAs(app, { firstName: 'Ben', lastName: 'Diaz' }),
    ]);
    const subject = await Subject.create({ name: 'Science', createdBy: teacher.user._id });
    lesson = await Lesson.create({
      title: 'Plants',
      content: '<p>Text</p>',
      subjectId: subject._id,
      teacherId: teacher.user._id,
      status: 'published',
    });
    quiz = await createQuiz();
  });

  const createQuiz = (fields = {}) =>
    Quiz.create({
      lessonId: lesson._id,
      teacherId: teacher.user._id,
      title: 'Plants quiz',
      durationSeconds: 300,
      passingScorePercent: 60,
      maxAttempts: 5,
      status: 'published',
      questions: [question('First', 2), question('Second', 1)],
      ...fields,
    });

  const start = async (who, of = quiz) =>
    (await who.agent.post(`/api/v1/quizzes/${of.id}/attempts`)).body.data.attempt;

  /** Take a quiz choosing these options in order; returns the attempt id. */
  async function take(who, choices, of = quiz) {
    const { id, questions } = await start(who, of);
    if (choices.length > 0) {
      const answers = choices.map((selectedOptionId, index) => ({
        questionId: questions[index].id,
        selectedOptionId,
        clientSeq: 1,
      }));
      await who.agent.put(`/api/v1/attempts/${id}/answers`).send({ answers }).expect(200);
    }
    await who.agent.post(`/api/v1/attempts/${id}/submit`).expect(200);
    return id;
  }

  const result = (who, id) => who.agent.get(`/api/v1/attempts/${id}/result`);
  const list = async (who, query = {}) => (await who.agent.get(RESULTS).query(query)).body.data;
  const names = (page) => page.items.map((item) => item.student.name).sort();

  describe('one result', () => {
    it('hides the answer key from students unless the quiz shows it', async () => {
      const id = await take(ana, ['a', 'b']);
      const res = await result(ana, id);
      expect(res.status).toBe(200);
      expect(res.body.data.attempt).toMatchObject({ review: null, result: { percentage: 66.67 } });
      expect(res.text).not.toMatch(ANSWER_KEY);
    });

    it('shows the answers when the quiz allows it, including unanswered questions', async () => {
      const open = await createQuiz({ showAnswersAfterSubmit: true });
      const id = await take(ana, ['b'], open);
      const { review } = (await result(ana, id)).body.data.attempt;
      expect(review).toHaveLength(2);
      expect(review[0]).toEqual({
        id: open.questions[0].id,
        type: 'multiple_choice',
        prompt: 'First',
        options: [
          { id: 'a', text: 'A' },
          { id: 'b', text: 'B' },
        ],
        points: 2,
        earnedPoints: 0,
        selectedOptionId: 'b',
        correctOptionId: 'a',
        isCorrect: false,
        explanation: 'BECAUSE',
      });
      expect(review[1]).toMatchObject({ selectedOptionId: null, isCorrect: false });
    });

    it('never shows answers before the attempt is finished', async () => {
      const open = await createQuiz({ showAnswersAfterSubmit: true });
      const { id } = await start(ana, open);
      for (const who of [ana, teacher]) {
        const res = await result(who, id);
        expect([res.status, res.body.error.code]).toEqual([409, 'ATTEMPT_IN_PROGRESS']);
        expect(res.text).not.toMatch(ANSWER_KEY);
      }
      // Overdue attempts are graded when someone looks.
      await Attempt.updateOne({ _id: id }, { expiresAt: new Date(Date.now() - 5000) });
      const { attempt } = (await result(teacher, id)).body.data;
      expect(attempt).toMatchObject({ status: 'expired', result: { percentage: 0 } });
    });

    it('is visible to its student, the quiz teacher, and admins only', async () => {
      const id = await take(ana, ['a', 'a']);
      expect((await request(app).get(`/api/v1/attempts/${id}/result`)).status).toBe(401);
      expect((await result(ben, id)).status).toBe(404);
      expect((await result(otherTeacher, id)).status).toBe(404);
      expect((await result(teacher, 'a'.repeat(24))).status).toBe(404);
      expect((await result(teacher, 'bad')).status).toBe(400);
      for (const who of [teacher, admin]) {
        const res = await result(who, id);
        expect(res.body.data.attempt).toMatchObject({
          student: { id: ana.user.id, name: 'Ana Cruz' },
          review: [{ isCorrect: true }, { isCorrect: true }],
        });
        expect(res.text).not.toContain(ana.user.email);
      }
    });

    it('reviews the questions as they were when the attempt started', async () => {
      const id = await take(ana, ['a', 'a']);
      await Quiz.updateOne(
        { _id: quiz._id },
        { 'questions.0.prompt': 'Changed', 'questions.0.correctOptionId': 'b', status: 'archived' },
      );
      const { attempt } = (await result(teacher, id)).body.data;
      expect(attempt.review[0]).toMatchObject({ prompt: 'First', correctOptionId: 'a' });
      expect(attempt.result.percentage).toBe(100);
    });
  });

  describe('teacher results', () => {
    it('lists finished attempts on own quizzes only', async () => {
      await take(ana, ['a', 'a']);
      await start(ben);
      const others = await createQuiz({ teacherId: otherTeacher.user._id, title: 'Theirs' });
      await take(ben, ['b', 'b'], others);

      expect(names(await list(teacher))).toEqual(['Ana Cruz']);
      expect(names(await list(otherTeacher))).toEqual(['Ben Diaz']);
      expect(names(await list(admin))).toEqual(['Ana Cruz', 'Ben Diaz']);
      // Filters narrow the scope and never widen it.
      expect((await list(teacher, { quizId: others.id })).items).toEqual([]);
      expect((await list(teacher, { studentId: ben.user.id })).items).toEqual([]);
      const res = await teacher.agent.get(RESULTS);
      expect(res.text).not.toMatch(ANSWER_KEY);
    });

    it('filters by quiz, student, outcome, and name, and paginates', async () => {
      const second = await createQuiz({ title: 'Second quiz' });
      await take(ana, ['a', 'a']);
      await take(ben, ['b', 'b']);
      await take(ben, ['a', 'a'], second);

      expect(names(await list(teacher, { quizId: quiz.id }))).toEqual(['Ana Cruz', 'Ben Diaz']);
      expect((await list(teacher, { studentId: ben.user.id })).pagination.total).toBe(2);
      expect(names(await list(teacher, { passed: 'false' }))).toEqual(['Ben Diaz']);
      expect((await list(teacher, { passed: 'true' })).pagination.total).toBe(2);
      expect(names(await list(teacher, { q: 'cruz  an' }))).toEqual(['Ana Cruz']);
      expect((await list(teacher, { q: '.*' })).items).toEqual([]);

      const page = await list(teacher, { limit: 2, page: 2 });
      expect(page.items).toHaveLength(1);
      expect(page.pagination).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
      expect((await teacher.agent.get(RESULTS).query({ passed: 'maybe' })).status).toBe(400);
    });

    it('is refused to students and signed-out visitors', async () => {
      const summary = `/api/v1/teacher/quizzes/${quiz.id}/summary`;
      for (const url of [RESULTS, summary]) {
        expect((await request(app).get(url)).status).toBe(401);
        expect((await ana.agent.get(url)).status).toBe(403);
      }
    });
  });

  describe('quiz summary', () => {
    const summary = (who, id = quiz.id) => who.agent.get(`/api/v1/teacher/quizzes/${id}/summary`);

    it('counts participation and averages every finished attempt', async () => {
      await take(ana, ['b', 'b']);
      await take(ana, ['a', 'b']);
      await take(ben, ['b', 'a']);
      await start(ben);
      expect((await summary(teacher)).body.data.summary).toEqual({
        quiz: { id: quiz.id, title: 'Plants quiz' },
        studentCount: 2,
        passedStudentCount: 1,
        finishedCount: 3,
        needsGradingCount: 0,
        inProgressCount: 1,
        averagePercentage: 33.33,
        highestPercentage: 66.67,
        lowestPercentage: 0,
      });
    });

    it('has no scores before anyone finishes, and is limited to the owner', async () => {
      await start(ana);
      expect((await summary(admin)).body.data.summary).toMatchObject({
        studentCount: 0,
        finishedCount: 0,
        inProgressCount: 1,
        averagePercentage: null,
        highestPercentage: null,
      });
      expect((await summary(otherTeacher)).status).toBe(404);
      expect((await summary(teacher, 'bad')).status).toBe(400);
    });
  });

  it("lists a student's finished attempts", async () => {
    const id = await take(ana, ['a', 'a']);
    await start(ana);
    const res = await ana.agent.get('/api/v1/attempts').query({ status: 'finished' });
    expect(res.body.data.items.map((item) => item.id)).toEqual([id]);
  });
});
