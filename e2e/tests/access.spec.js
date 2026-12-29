import { ACCOUNTS } from '../support/environment.js';
import { dataOf, expect, signIn, test } from '../support/test.js';

test('students cannot open a lesson before it is published', async ({ page, content }) => {
  const draft = await content.lesson({ publish: false });
  await signIn(page.request, ACCOUNTS.student);

  await page.goto(`/student/lessons/${draft.id}`);
  await expect(page.getByText('Lesson not found')).toBeVisible();
  expect((await page.request.get(`/api/v1/lessons/${draft.id}`)).status()).toBe(404);
});

test("teachers cannot open or change another teacher's lesson", async ({ page, content }) => {
  const lesson = await content.lesson();
  await signIn(page.request, ACCOUNTS.otherTeacher);

  await page.goto(`/teacher/lessons/${lesson.id}/edit`);
  await expect(page.getByText('Lesson not found')).toBeVisible();

  const change = await page.request.patch(`/api/v1/lessons/${lesson.id}`, {
    data: { title: 'Taken over' },
  });
  expect(change.status()).toBe(404);
});

test("students cannot open another student's attempt or result", async ({
  page,
  content,
  requestAs,
}) => {
  const quiz = await content.quiz();
  const student = await requestAs('student');
  const { attempt } = await dataOf(await student.post(`/api/v1/quizzes/${quiz.id}/attempts`));
  await dataOf(await student.post(`/api/v1/attempts/${attempt.id}/submit`));
  // Its owner can open it, so the refusals below are about who is asking.
  await dataOf(await student.get(`/api/v1/attempts/${attempt.id}/result`));

  await signIn(page.request, ACCOUNTS.otherStudent);
  await page.goto(`/student/attempts/${attempt.id}`);
  await expect(page.getByText('Attempt not found')).toBeVisible();
  expect((await page.request.get(`/api/v1/attempts/${attempt.id}`)).status()).toBe(404);
  expect((await page.request.get(`/api/v1/attempts/${attempt.id}/result`)).status()).toBe(404);
});
