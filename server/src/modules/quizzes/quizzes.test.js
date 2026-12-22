import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { signInAs, useTestDatabase } from '../../test/helpers.js';
import { AuditLog } from '../audit/auditLog.model.js';
import { Lesson } from '../lessons/lesson.model.js';
import { Subject } from '../subjects/subject.model.js';
import { Quiz } from './quiz.model.js';
import { MAX_QUESTIONS } from './quizzes.validation.js';

const app = createApp();
const URL = '/api/v1/quizzes';

const choice = (overrides = {}) => ({
  type: 'multiple_choice',
  prompt: 'PROMPT-SECRET What do plants absorb?',
  options: [
    { id: 'a', text: 'Carbon dioxide' },
    { id: 'b', text: 'Helium' },
  ],
  correctOptionId: 'a',
  points: 2,
  explanation: 'EXPLANATION-SECRET',
  ...overrides,
});
const trueFalse = (overrides = {}) => ({
  type: 'true_false',
  prompt: 'The sun is a star.',
  correctOptionId: 'true',
  points: 1,
  ...overrides,
});
const validQuiz = (overrides = {}) => ({
  title: 'Plants quiz',
  durationSeconds: 300,
  questions: [choice(), trueFalse()],
  ...overrides,
});

describe('quizzes API', () => {
  useTestDatabase();

  let teacher;
  let otherTeacher;
  let student;
  let admin;
  let lesson;

  beforeEach(async () => {
    [teacher, otherTeacher, student, admin] = await Promise.all([
      signInAs(app, { role: 'teacher' }),
      signInAs(app, { role: 'teacher' }),
      signInAs(app, { role: 'student' }),
      signInAs(app, { role: 'admin' }),
    ]);
    const subject = await Subject.create({ name: 'Science', createdBy: teacher.user._id });
    lesson = await Lesson.create({
      title: 'Plants',
      content: '<p>Text</p>',
      subjectId: subject._id,
      teacherId: teacher.user._id,
      status: 'published',
      publishedAt: new Date(),
    });
  });

  const lessonUrl = () => `/api/v1/lessons/${lesson.id}/quizzes`;
  const createQuiz = async (overrides, agent = teacher.agent) => {
    const res = await agent.post(lessonUrl()).send(validQuiz(overrides));
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.data.quiz;
  };
  const createPublished = async (overrides) => {
    const quiz = await createQuiz(overrides);
    expect((await teacher.agent.post(`${URL}/${quiz.id}/publish`)).status).toBe(200);
    return quiz;
  };
  const titles = (res) => res.body.data.items.map((quiz) => quiz.title);

  describe('creating', () => {
    it('creates a draft with defaults and fixed true/false options', async () => {
      const quiz = await createQuiz();

      expect(quiz).toMatchObject({
        title: 'Plants quiz',
        instructions: '',
        durationSeconds: 300,
        passingScorePercent: 60,
        maxAttempts: 1,
        showAnswersAfterSubmit: false,
        status: 'draft',
        publishedAt: null,
        questionCount: 2,
        totalPoints: 3,
        lesson: { id: lesson.id, title: 'Plants' },
        teacher: { id: teacher.user.id },
      });
      expect(quiz.questions[0]).toMatchObject(choice());
      expect(quiz.questions[1]).toMatchObject({
        correctOptionId: 'true',
        options: [
          { id: 'true', text: 'True' },
          { id: 'false', text: 'False' },
        ],
      });
    });

    it('keeps answer keys out of the audit log', async () => {
      const { id } = await createQuiz();
      await teacher.agent.patch(`${URL}/${id}`).send({ questions: [choice()] });
      const entries = await AuditLog.find({ targetType: 'quiz' }).lean();
      expect(entries.map((entry) => entry.action)).toEqual(['quiz.created', 'quiz.updated']);
      expect(JSON.stringify(entries)).not.toMatch(/SECRET|correctOptionId/);
    });

    it("gives an admin-created quiz to the lesson's teacher", async () => {
      const quiz = await createQuiz({}, admin.agent);
      expect(quiz.teacher.id).toBe(teacher.user.id);
      expect((await teacher.agent.get(`${URL}/${quiz.id}`)).status).toBe(200);
    });

    it('rejects anonymous users, students, and other teachers', async () => {
      const post = (agent) => agent.post(lessonUrl()).send(validQuiz());
      expect((await post(request(app))).status).toBe(401);
      expect((await post(student.agent)).status).toBe(403);
      expect((await post(otherTeacher.agent)).status).toBe(404);
      expect(await Quiz.countDocuments()).toBe(0);
    });

    it('rejects an archived lesson', async () => {
      await Lesson.updateOne({ _id: lesson._id }, { status: 'archived' });
      const res = await teacher.agent.post(lessonUrl()).send(validQuiz());
      expect([res.status, res.body.error.code]).toEqual([409, 'LESSON_ARCHIVED']);
    });

    it.each([
      ['a missing title', { title: ' ' }, 'title'],
      ['no duration', { durationSeconds: undefined }, 'durationSeconds'],
      ['a too short duration', { durationSeconds: 5 }, 'durationSeconds'],
      ['a too long duration', { durationSeconds: 99_999 }, 'durationSeconds'],
      ['a passing score above 100', { passingScorePercent: 101 }, 'passingScorePercent'],
      ['zero attempts', { maxAttempts: 0 }, 'maxAttempts'],
      ['a client-set status', { status: 'published' }, ''],
      ['a client-set owner', { teacherId: '0'.repeat(24) }, ''],
      ['too many questions', { questions: Array(MAX_QUESTIONS + 1).fill(choice()) }, 'questions'],
    ])('rejects %s', async (_name, overrides, path) => {
      const res = await teacher.agent.post(lessonUrl()).send(validQuiz(overrides));
      expect(res.status).toBe(400);
      expect(res.body.error.details.map((detail) => detail.path)).toContain(path);
    });

    const option = (id, text) => ({ id, text });
    it.each([
      ['an empty prompt', choice({ prompt: '  ' }), 'prompt'],
      ['zero points', choice({ points: 0 }), 'points'],
      ['negative points', choice({ points: -1 }), 'points'],
      ['fractional points', choice({ points: 1.5 }), 'points'],
      ['one option', choice({ options: [option('a', 'A')] }), 'options'],
      [
        'a blank option',
        choice({ options: [option('a', 'A'), option('b', ' ')] }),
        'options.1.text',
      ],
      [
        'repeated option text',
        choice({ options: [option('a', 'Same'), option('b', ' same ')] }),
        'options.1.text',
      ],
      [
        'repeated option ids',
        choice({ options: [option('a', 'A'), option('a', 'B')] }),
        'options.1.id',
      ],
      ['no correct answer', choice({ correctOptionId: undefined }), 'correctOptionId'],
      ['an unknown correct answer', choice({ correctOptionId: 'z' }), 'correctOptionId'],
      ['several correct answers', choice({ correctOptionId: ['a', 'b'] }), 'correctOptionId'],
      ['a bad true/false answer', trueFalse({ correctOptionId: 'maybe' }), 'correctOptionId'],
      ['an unsupported type', choice({ type: 'matching' }), 'type'],
    ])('rejects a question with %s', async (_name, question, path) => {
      const res = await teacher.agent
        .post(lessonUrl())
        .send(validQuiz({ questions: [trueFalse(), question] }));
      expect(res.status).toBe(400);
      expect(res.body.error.details.map((detail) => detail.path)).toContain(`questions.1.${path}`);
    });

    it('accepts a large quiz', async () => {
      const big = choice({ prompt: 'x'.repeat(1000), explanation: 'y'.repeat(1000) });
      const quiz = await createQuiz({ questions: Array(MAX_QUESTIONS).fill(big) });
      expect(quiz.questionCount).toBe(MAX_QUESTIONS);
    });
  });

  describe('student access', () => {
    const LEAKS = /SECRET|correctOptionId|explanation|"questions"|Carbon dioxide|"points"/;

    it('shows quiz details without questions or answers', async () => {
      const { id } = await createPublished({ instructions: 'Read carefully.' });

      const detail = await student.agent.get(`${URL}/${id}`);
      expect(detail.status).toBe(200);
      expect(detail.body.data.quiz).toEqual({
        id,
        title: 'Plants quiz',
        instructions: 'Read carefully.',
        durationSeconds: 300,
        passingScorePercent: 60,
        maxAttempts: 1,
        extraAttempts: 0,
        showAnswersAfterSubmit: false,
        awardsCertificate: false,
        questionCount: 2,
        totalPoints: 3,
        lesson: { id: lesson.id, title: 'Plants' },
      });
      expect(detail.text).not.toMatch(LEAKS);

      const list = await student.agent.get(lessonUrl());
      expect(titles(list)).toEqual(['Plants quiz']);
      expect(list.text).not.toMatch(LEAKS);
    });

    it('hides drafts, archived quizzes, and the staff list', async () => {
      const draft = await createQuiz();
      const archived = await createPublished();
      await teacher.agent.delete(`${URL}/${archived.id}`);

      expect((await student.agent.get(`${URL}/${draft.id}`)).status).toBe(404);
      expect((await student.agent.get(`${URL}/${archived.id}`)).status).toBe(404);
      for (const query of ['', '?status=draft', '?status=archived']) {
        expect(titles(await student.agent.get(lessonUrl() + query))).toEqual([]);
      }
      expect((await student.agent.get(URL)).status).toBe(403);
    });

    it('hides a published quiz while its lesson is unavailable', async () => {
      const { id } = await createPublished();
      await Lesson.updateOne({ _id: lesson._id }, { status: 'draft' });
      expect((await student.agent.get(`${URL}/${id}`)).status).toBe(404);
      expect((await student.agent.get(lessonUrl())).status).toBe(404);
    });

    it('blocks every change', async () => {
      const { id } = await createPublished();
      const responses = await Promise.all([
        student.agent.patch(`${URL}/${id}`).send({ title: 'Hacked' }),
        student.agent.delete(`${URL}/${id}`),
        student.agent.post(`${URL}/${id}/publish`),
        student.agent.post(`${URL}/${id}/unpublish`),
        student.agent.post(`${URL}/${id}/restore`),
      ]);
      expect(responses.map((res) => res.status)).toEqual([403, 403, 403, 403, 403]);
    });
  });

  it("hides another teacher's quizzes and blocks every change", async () => {
    const { id } = await createPublished();
    const { agent } = otherTeacher;
    const responses = await Promise.all([
      agent.get(`${URL}/${id}`),
      agent.get(lessonUrl()),
      agent.patch(`${URL}/${id}`).send({ title: 'Hacked' }),
      agent.delete(`${URL}/${id}`),
      agent.post(`${URL}/${id}/unpublish`),
    ]);
    expect(responses.map((res) => res.status)).toEqual([404, 404, 404, 404, 404]);
    expect(titles(await agent.get(URL))).toEqual([]);
    expect(await Quiz.findById(id).lean()).toMatchObject({
      title: 'Plants quiz',
      status: 'published',
    });
  });

  describe('updating', () => {
    it('reorders, edits, adds, and removes questions with stable ids', async () => {
      const quiz = await createQuiz({ questions: [choice(), trueFalse(), trueFalse()] });
      const [first, second] = quiz.questions;

      const res = await teacher.agent.patch(`${URL}/${quiz.id}`).send({
        questions: [
          trueFalse({ id: second.id, correctOptionId: 'false' }),
          choice({ id: first.id, points: 5 }),
          trueFalse({ prompt: 'New' }),
        ],
      });

      expect(res.status).toBe(200);
      const { questions, totalPoints } = res.body.data.quiz;
      expect(questions.slice(0, 2).map((q) => q.id)).toEqual([second.id, first.id]);
      expect(questions[0].correctOptionId).toBe('false');
      expect(quiz.questions.map((q) => q.id)).not.toContain(questions[2].id);
      expect(totalPoints).toBe(7);
    });

    it('replaces unknown question ids and rejects repeated ones', async () => {
      const quiz = await createQuiz();
      const foreign = 'f'.repeat(24);
      const patch = (questions) => teacher.agent.patch(`${URL}/${quiz.id}`).send({ questions });

      const res = await patch([trueFalse({ id: foreign })]);
      expect(res.body.data.quiz.questions[0].id).not.toBe(foreign);

      const { id } = res.body.data.quiz.questions[0];
      expect((await patch([trueFalse({ id }), trueFalse({ id })])).status).toBe(400);
    });

    it('changes settings only, leaving questions alone', async () => {
      const quiz = await createQuiz();
      const res = await teacher.agent
        .patch(`${URL}/${quiz.id}`)
        .send({ durationSeconds: 600, showAnswersAfterSubmit: true });
      expect(res.body.data.quiz).toMatchObject({
        durationSeconds: 600,
        showAnswersAfterSubmit: true,
        questions: quiz.questions,
      });
      for (const body of [{}, { status: 'published' }, { lessonId: lesson.id }]) {
        expect((await teacher.agent.patch(`${URL}/${quiz.id}`).send(body)).status).toBe(400);
      }
    });

    it('keeps at least one question in a published quiz', async () => {
      const { id } = await createPublished();
      const res = await teacher.agent.patch(`${URL}/${id}`).send({ questions: [] });
      expect([res.status, res.body.error.code]).toEqual([409, 'QUIZ_INCOMPLETE']);
      expect((await Quiz.findById(id)).questions).toHaveLength(2);
    });
  });

  it('goes through publish, unpublish, archive, and restore', async () => {
    const { id } = await createQuiz();
    const act = async (method, path = '') => {
      const res = await teacher.agent[method](`${URL}/${id}${path}`);
      return [res.status, res.body.data?.quiz.status ?? res.body.error.code];
    };

    expect(await act('post', '/publish')).toEqual([200, 'published']);
    expect(await act('post', '/publish')).toEqual([200, 'published']);
    expect(await AuditLog.countDocuments({ action: 'quiz.published' })).toBe(1);
    expect(await act('post', '/unpublish')).toEqual([200, 'draft']);
    expect(await act('delete')).toEqual([200, 'archived']);
    expect(await act('post', '/publish')).toEqual([409, 'INVALID_QUIZ_STATUS']);
    const edit = await teacher.agent.patch(`${URL}/${id}`).send({ title: 'x' });
    expect(edit.body.error.code).toBe('QUIZ_ARCHIVED');
    expect(await act('post', '/restore')).toEqual([200, 'draft']);
  });

  it('publishes only with questions and a lesson that is not archived', async () => {
    const empty = await createQuiz({ questions: [] });
    const noQuestions = await teacher.agent.post(`${URL}/${empty.id}/publish`);
    expect([noQuestions.status, noQuestions.body.error.code]).toEqual([409, 'QUIZ_INCOMPLETE']);

    const quiz = await createQuiz();
    await Lesson.updateOne({ _id: lesson._id }, { status: 'archived' });
    const archived = await teacher.agent.post(`${URL}/${quiz.id}/publish`);
    expect([archived.status, archived.body.error.code]).toEqual([409, 'LESSON_ARCHIVED']);
  });

  it('lists with totals, search, status filter, and pagination, without answer keys', async () => {
    await createQuiz({ title: 'First (a)' });
    await createPublished({ title: 'Second' });
    const gone = await createQuiz({ title: 'Gone' });
    await teacher.agent.delete(`${URL}/${gone.id}`);

    const all = await teacher.agent.get(URL);
    expect(titles(all)).toEqual(['Second', 'First (a)']);
    expect(all.body.data.items[0]).toMatchObject({ questionCount: 2, totalPoints: 3 });
    expect(all.text).not.toMatch(/SECRET|correctOptionId/);

    expect(titles(await teacher.agent.get(`${URL}?status=published`))).toEqual(['Second']);
    expect(titles(await teacher.agent.get(`${URL}?status=archived`))).toEqual(['Gone']);
    expect(titles(await teacher.agent.get(URL).query({ q: '(A' }))).toEqual(['First (a)']);
    expect(titles(await admin.agent.get(`${URL}?page=2&limit=1`))).toEqual(['First (a)']);
    expect((await teacher.agent.get(`${URL}?status=x`)).status).toBe(400);
    expect((await teacher.agent.get(`${URL}/bad-id`)).status).toBe(400);
  });
});
