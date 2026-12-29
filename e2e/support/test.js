import { randomUUID } from 'node:crypto';
import { expect, test as base } from '@playwright/test';
import { ACCOUNTS, BASE_URL } from './environment.js';

export { expect };

/** A name no other test uses, so tests can share one database. */
export const unique = (name) => `${name} ${randomUUID().slice(0, 8)}`;

/** Unwrap an API response, or fail with what the server said. */
export async function dataOf(response) {
  if (!response.ok()) {
    throw new Error(`${response.url()} answered ${response.status()}: ${await response.text()}`);
  }
  return (await response.json()).data;
}

/** Sign in without the form. A page's own `request` shares its cookies with the page. */
export async function signIn(request, { email, password }) {
  await dataOf(await request.post('/api/v1/auth/login', { data: { email, password } }));
}

/** Two questions worth 3 points together. */
const QUESTIONS = [
  {
    type: 'multiple_choice',
    prompt: 'Which planet is closest to the Sun?',
    options: [
      { id: 'a', text: 'Venus' },
      { id: 'b', text: 'Mercury' },
    ],
    correctOptionId: 'b',
    points: 2,
    explanation: 'Mercury orbits closest to the Sun.',
  },
  {
    type: 'true_false',
    prompt: 'The Moon is a star.',
    correctOptionId: 'false',
    points: 1,
    explanation: 'The Moon reflects sunlight.',
  },
];

/** Makes content through the API, as one teacher. */
class Content {
  constructor(request) {
    this.request = request;
  }

  async post(path, data) {
    return dataOf(await this.request.post(`/api/v1${path}`, { data }));
  }

  async lesson({ publish = true } = {}) {
    const { subject } = await this.post('/subjects', { name: unique('Subject') });
    const { lesson } = await this.post('/lessons', {
      title: unique('Lesson'),
      content: '<p>The Sun is a star.</p>',
      subjectId: subject.id,
    });
    if (publish) await this.post(`/lessons/${lesson.id}/publish`);
    return lesson;
  }

  /** A published quiz in its own published lesson. */
  async quiz(fields = {}) {
    const lesson = await this.lesson();
    const { quiz } = await this.post(`/lessons/${lesson.id}/quizzes`, {
      title: unique('Quiz'),
      durationSeconds: 600,
      questions: QUESTIONS,
      ...fields,
    });
    await this.post(`/quizzes/${quiz.id}/publish`);
    return quiz;
  }
}

export const test = base.extend({
  /** `await requestAs('student')` gives an API client signed in to that account. */
  requestAs: async ({ playwright }, use) => {
    const contexts = [];
    await use(async (name) => {
      const context = await playwright.request.newContext({ baseURL: BASE_URL });
      contexts.push(context);
      await signIn(context, ACCOUNTS[name]);
      return context;
    });
    await Promise.all(contexts.map((context) => context.dispose()));
  },

  content: async ({ requestAs }, use) => {
    await use(new Content(await requestAs('teacher')));
  },
});
