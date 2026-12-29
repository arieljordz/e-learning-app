import { ACCOUNTS } from '../support/environment.js';
import { expect, signIn, test, unique } from '../support/test.js';

test('a teacher publishes a lesson with a quiz, and a student finds it', async ({
  page,
  browser,
}) => {
  test.slow(); // One long journey through many pages.
  const subject = unique('Astronomy');
  const lesson = unique('The planets');
  const quiz = unique('Planets quiz');

  await signIn(page.request, ACCOUNTS.teacher);

  await test.step('create the subject', async () => {
    await page.goto('/teacher/subjects');
    await page.getByRole('button', { name: 'New subject' }).click();
    const dialog = page.getByRole('dialog', { name: 'New subject' });
    await dialog.getByLabel('Name').fill(subject);
    await dialog.getByRole('button', { name: 'Create subject' }).click();
    await expect(dialog).toBeHidden();
  });

  await test.step('write and publish the lesson', async () => {
    await page.goto('/teacher/lessons/new');
    await page.getByLabel('Title').fill(lesson);
    await page.getByLabel('Subject', { exact: true }).selectOption({ label: subject });
    await page.getByRole('textbox', { name: 'Content' }).fill('Eight planets orbit the Sun.');
    await page.getByRole('button', { name: 'Save lesson' }).click();

    await expect(page.getByRole('heading', { level: 1, name: lesson })).toBeVisible();
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(page.getByText('Lesson published. Students can read it now.')).toBeVisible();
  });

  await test.step('write and publish the quiz', async () => {
    await page.goto('/teacher/quizzes/new');
    await page.getByLabel('Lesson', { exact: true }).selectOption({ label: lesson });
    await page.getByLabel('Title').fill(quiz);

    await page.getByRole('button', { name: 'Add multiple choice' }).click();
    const first = page.getByRole('region', { name: /^Question 1/ });
    await first.getByLabel('Question', { exact: true }).fill('Which planet is the largest?');
    await first.getByLabel('Option 1', { exact: true }).fill('Jupiter');
    await first.getByLabel('Option 2', { exact: true }).fill('Mars');
    await first.getByLabel('Option 1 is correct').check();

    await page.getByRole('button', { name: 'Add true/false' }).click();
    const second = page.getByRole('region', { name: /^Question 2/ });
    await second.getByLabel('Question', { exact: true }).fill('Earth is a planet.');
    await second.getByLabel('True', { exact: true }).check();

    await page.getByRole('button', { name: 'Save quiz' }).click();
    await expect(page.getByRole('heading', { level: 1, name: quiz })).toBeVisible();
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(page.getByText('Quiz published.')).toBeVisible();
  });

  await test.step('find both as a student', async () => {
    const context = await browser.newContext();
    const studentPage = await context.newPage();
    await signIn(studentPage.request, ACCOUNTS.student);
    await studentPage.goto('/student/lessons');
    await studentPage.getByLabel('Search').fill(lesson);
    await studentPage.getByRole('link', { name: lesson }).click();
    await expect(studentPage.getByText('Eight planets orbit the Sun.')).toBeVisible();
    await studentPage.getByRole('link', { name: `View quiz: ${quiz}` }).click();
    await expect(studentPage.getByRole('heading', { level: 1, name: quiz })).toBeVisible();
    await context.close();
  });
});

test('a lesson without a title or subject is not saved', async ({ page }) => {
  await signIn(page.request, ACCOUNTS.teacher);
  await page.goto('/teacher/lessons/new');
  await page.getByRole('button', { name: 'Save lesson' }).click();

  await expect(page.getByLabel('Title')).toHaveAccessibleDescription('Required.');
  await expect(page.getByLabel('Subject', { exact: true })).toHaveAccessibleDescription(
    'Choose a subject.',
  );
  await expect(page).toHaveURL('/teacher/lessons/new');
});
