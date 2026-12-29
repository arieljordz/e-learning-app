import { ACCOUNTS } from '../support/environment.js';
import { dataOf, expect, signIn, test } from '../support/test.js';

test.beforeEach(({ page }) => signIn(page.request, ACCOUNTS.student));

/** Open the quiz, start it, and wait for the first question. */
async function startQuiz(page, quiz) {
  await page.goto(`/student/quizzes/${quiz.id}`);
  await page.getByRole('button', { name: 'Start quiz' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start quiz' }).click();
  await expect(page.getByRole('group', { name: /^Question 1 of 2/ })).toBeVisible();
}

/** Choose an option and wait until the server has stored it. */
async function choose(page, option) {
  const stored = page.waitForResponse(
    (response) => response.request().method() === 'PUT' && response.url().endsWith('/answers'),
  );
  await page.getByRole('radio', { name: option, exact: true }).check();
  expect((await stored).status()).toBe(200);
}

/** API address of the attempt that is on the screen. */
const attemptPath = (page) => `/api/v1/attempts/${new URL(page.url()).pathname.split('/').pop()}`;

const getAttempt = async (page) =>
  (await dataOf(await page.request.get(attemptPath(page)))).attempt;

/** The value beside a label on the result page, such as "3 of 3" for "Points". */
const fact = (page, label) =>
  page
    .locator('dl > div')
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator('dd');

async function secondsLeft(page) {
  const [minutes, seconds] = (await page.getByRole('timer').innerText()).split(':').map(Number);
  return minutes * 60 + seconds;
}

test('a student takes a quiz and passes', async ({ page, content }) => {
  const quiz = await content.quiz({ showAnswersAfterSubmit: true });
  await startQuiz(page, quiz);

  await choose(page, 'Mercury');
  await page.getByRole('button', { name: 'Next' }).click();
  await choose(page, 'False');
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await expect(page.getByText('Every question has an answer.')).toBeVisible();
  await page.getByRole('button', { name: 'Submit quiz' }).click();

  await expect(page.getByRole('heading', { name: 'Nice work, you passed' })).toBeVisible();
  await expect(page.getByText('100%', { exact: true })).toBeVisible();
  await expect(fact(page, 'Points')).toHaveText('3 of 3');
  await expect(page.getByText('Mercury orbits closest to the Sun.')).toBeVisible();
});

test('wrong and missing answers score nothing, and use up the only attempt', async ({
  page,
  content,
}) => {
  const quiz = await content.quiz({ maxAttempts: 1 });
  await startQuiz(page, quiz);

  await choose(page, 'Venus');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await expect(page.getByText(/^1 of 2 questions unanswered/)).toBeVisible();
  await page.getByRole('button', { name: 'Submit quiz' }).click();

  await expect(page.getByRole('heading', { name: 'Not passed this time' })).toBeVisible();
  await expect(fact(page, 'Points')).toHaveText('0 of 3');
  await expect(fact(page, 'Answered')).toHaveText('1 of 2');

  await page.getByRole('link', { name: 'Back to quiz' }).click();
  await expect(page.getByText('No attempts left')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start quiz' })).toBeHidden();
});

test('refreshing keeps the answers and does not reset the timer', async ({ page, content }) => {
  const quiz = await content.quiz();
  await startQuiz(page, quiz);
  await choose(page, 'Mercury');
  const { expiresAt } = await getAttempt(page);

  // Long enough to tell a timer that kept running from one that started again.
  await expect.poll(() => secondsLeft(page), { timeout: 15_000 }).toBeLessThanOrEqual(595);
  await page.reload();

  await expect(page.getByRole('radio', { name: 'Mercury' })).toBeChecked();
  expect(await secondsLeft(page)).toBeLessThanOrEqual(595);
  expect((await getAttempt(page)).expiresAt).toBe(expiresAt);
});

test('the browser never receives the right answers before submitting', async ({
  page,
  content,
}) => {
  const quiz = await content.quiz({ showAnswersAfterSubmit: true });
  const bodies = [];
  page.on('response', (response) => {
    if (response.url().includes('/api/v1/')) bodies.push(response.text());
  });

  await startQuiz(page, quiz);
  await choose(page, 'Mercury');
  const received = (await Promise.all(bodies)).join('\n');

  // Proves the questions were among what was collected.
  expect(received).toContain('Which planet is closest to the Sun?');
  expect(received).not.toMatch(/correctOptionId|acceptedAnswers|isCorrect|explanation/);
  expect(received).not.toContain('Mercury orbits closest to the Sun.');
});

test('when time runs out, saved answers are graded and no more are accepted', async ({
  page,
  content,
}) => {
  test.setTimeout(90_000); // The shortest quiz allowed takes 30 real seconds.
  const quiz = await content.quiz({ durationSeconds: 30 });
  await startQuiz(page, quiz);
  await choose(page, 'Mercury');
  const { questions } = await getAttempt(page);

  await expect(page.getByText('Time is up', { exact: true })).toBeVisible({ timeout: 45_000 });
  await expect(fact(page, 'Points')).toHaveText('2 of 3');

  const late = await page.request.put(`${attemptPath(page)}/answers`, {
    data: {
      answers: [{ questionId: questions[1].id, selectedOptionId: 'false', clientSeq: Date.now() }],
    },
  });
  expect(late.status()).toBe(409);
  expect((await late.json()).error.code).toBe('ATTEMPT_CLOSED');
});
