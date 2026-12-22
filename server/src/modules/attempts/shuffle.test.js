import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { signInAs, useTestDatabase } from '../../test/helpers.js';
import { Lesson } from '../lessons/lesson.model.js';
import { Quiz } from '../quizzes/quiz.model.js';
import { Subject } from '../subjects/subject.model.js';
import { Attempt } from './attempt.model.js';

const app = createApp();
const API = '/api/v1';
// Enough of each that a shuffle leaving the order unchanged is practically impossible.
const PROMPTS = Array.from({ length: 30 }, (_, index) => `Question ${index + 1}`);
const OPTION_IDS = ['a', 'b', 'c', 'd', 'e', 'f'];

describe('question randomization', () => {
  useTestDatabase();

  let teacher;
  let student;
  let lesson;

  beforeEach(async () => {
    [teacher, student] = await Promise.all([
      signInAs(app, { role: 'teacher' }),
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
  });

  /** 29 multiple-choice questions and one true/false question, through the API. */
  async function createQuiz(settings) {
    const questions = PROMPTS.map((prompt, index) =>
      index === 0
        ? { type: 'true_false', prompt, points: 1, correctOptionId: 'false' }
        : {
            type: 'multiple_choice',
            prompt,
            points: 1,
            options: OPTION_IDS.map((id) => ({ id, text: `Option ${id}` })),
            correctOptionId: 'a',
          },
    );
    const created = await teacher.agent
      .post(`${API}/lessons/${lesson.id}/quizzes`)
      .send({ title: 'Quiz', durationSeconds: 300, maxAttempts: 5, questions, ...settings });
    expect(created.status).toBe(201);
    const { quiz } = created.body.data;
    expect((await teacher.agent.post(`${API}/quizzes/${quiz.id}/publish`)).status).toBe(200);
    return quiz;
  }

  async function start(quiz, expected = 201) {
    const res = await student.agent.post(`${API}/quizzes/${quiz.id}/attempts`);
    expect(res.status).toBe(expected);
    return res.body.data.attempt;
  }

  const prompts = ({ questions }) => questions.map(({ prompt }) => prompt);
  const optionOrders = ({ questions }) =>
    questions
      .filter(({ type }) => type === 'multiple_choice')
      .map(({ options }) => options.map(({ id }) => id).join(''));
  const byNumber = (list) => list.toSorted((a, b) => a.split(' ')[1] - b.split(' ')[1]);

  it('keeps the original order by default, also for quizzes older than the settings', async () => {
    const quiz = await createQuiz();
    expect(quiz).toMatchObject({ shuffleQuestions: false, shuffleOptions: false });
    await Quiz.collection.updateOne(
      { title: 'Quiz' },
      { $unset: { shuffleQuestions: '', shuffleOptions: '' } },
    );
    const attempt = await start(quiz);
    expect(prompts(attempt)).toEqual(PROMPTS);
    expect(new Set(optionOrders(attempt))).toEqual(new Set(['abcdef']));
    const staff = await teacher.agent.get(`${API}/quizzes/${quiz.id}`);
    expect(staff.body.data.quiz).toMatchObject({ shuffleQuestions: false, shuffleOptions: false });
  });

  it('shuffles only the questions', async () => {
    const attempt = await start(await createQuiz({ shuffleQuestions: true }));
    expect(prompts(attempt)).not.toEqual(PROMPTS);
    expect(byNumber(prompts(attempt))).toEqual(PROMPTS);
    expect(new Set(optionOrders(attempt))).toEqual(new Set(['abcdef']));
  });

  it('shuffles only multiple-choice options; true comes before false', async () => {
    const attempt = await start(await createQuiz({ shuffleOptions: true }));
    expect(prompts(attempt)).toEqual(PROMPTS);
    const orders = optionOrders(attempt);
    expect(new Set(orders).size).toBeGreaterThan(1);
    for (const order of orders) expect([...order].sort().join('')).toBe('abcdef');
    expect(attempt.questions[0].options.map(({ id }) => id)).toEqual(['true', 'false']);
  });

  it('keeps one order per attempt and draws a new one for the next', async () => {
    const quiz = await createQuiz({ shuffleQuestions: true, shuffleOptions: true });
    const first = await start(quiz);
    const reloaded = await student.agent.get(`${API}/attempts/${first.id}`);
    expect(reloaded.body.data.attempt.questions).toEqual(first.questions);
    expect((await start(quiz, 200)).questions).toEqual(first.questions);

    await student.agent.post(`${API}/attempts/${first.id}/submit`);
    expect(prompts(await start(quiz))).not.toEqual(prompts(first));

    // The teacher's own quiz stays in the order they wrote.
    const staff = await teacher.agent.get(`${API}/quizzes/${quiz.id}`);
    expect(prompts(staff.body.data.quiz)).toEqual(PROMPTS);
  });

  it('grades correctly and reviews in the order the student saw', async () => {
    const quiz = await createQuiz({
      shuffleQuestions: true,
      shuffleOptions: true,
      showAnswersAfterSubmit: true,
    });
    const attempt = await start(quiz);
    const answers = attempt.questions.map(({ id, type }, index) => ({
      questionId: id,
      selectedOptionId: type === 'true_false' ? 'false' : index < 10 ? 'b' : 'a',
      clientSeq: 1,
    }));
    const wrong = answers.filter(({ selectedOptionId }) => selectedOptionId === 'b').length;
    const attemptUrl = `${API}/attempts/${attempt.id}`;
    expect((await student.agent.put(`${attemptUrl}/answers`).send({ answers })).status).toBe(200);
    const submitted = await student.agent.post(`${attemptUrl}/submit`);
    expect(submitted.body.data.attempt.result.correctCount).toBe(PROMPTS.length - wrong);

    const result = await student.agent.get(`${attemptUrl}/result`);
    expect(JSON.stringify(result.body)).toContain('"review":[');
    const order = [...JSON.stringify(result.body).matchAll(/"prompt":"(Question \d+)"/g)];
    expect(order.map(([, prompt]) => prompt)).toEqual(prompts(attempt));
  });

  it('applies changed settings to new attempts only', async () => {
    const quiz = await createQuiz();
    const attempt = await start(quiz);
    const res = await teacher.agent
      .patch(`${API}/quizzes/${quiz.id}`)
      .send({ shuffleQuestions: true });
    expect(res.body.data.quiz.shuffleQuestions).toBe(true);
    const again = await student.agent.get(`${API}/attempts/${attempt.id}`);
    expect(prompts(again.body.data.attempt)).toEqual(PROMPTS);
    expect(await Attempt.countDocuments()).toBe(1);
  });

  it('rejects settings that are not true or false', async () => {
    const res = await teacher.agent
      .post(`${API}/lessons/${lesson.id}/quizzes`)
      .send({ title: 'Quiz', durationSeconds: 300, shuffleQuestions: 'yes' });
    expect(res.status).toBe(400);
  });
});
