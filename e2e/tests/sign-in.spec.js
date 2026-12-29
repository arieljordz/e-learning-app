import { ACCOUNTS } from '../support/environment.js';
import { expect, signIn, test, unique } from '../support/test.js';

async function submitSignIn(page, { email, password }) {
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

for (const role of ['admin', 'teacher', 'student']) {
  test(`${role} signs in and lands on their own home page`, async ({ page }) => {
    await page.goto('/login');
    await submitSignIn(page, ACCOUNTS[role]);

    await expect(page).toHaveURL(`/${role}`);
    await expect(
      page.getByRole('heading', { level: 1, name: `Hi, ${ACCOUNTS[role].firstName}` }),
    ).toBeVisible();
  });
}

test('empty fields are explained', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  await expect(page.getByText('Email is required.')).toBeVisible();
  await expect(page.getByText('Password is required.')).toBeVisible();
  await expect(page.getByLabel('Email', { exact: true })).toBeFocused();
});

test('a wrong password is refused', async ({ page }) => {
  await page.goto('/login');
  await submitSignIn(page, { ...ACCOUNTS.student, password: 'not-the-password' });

  await expect(page.getByRole('alert')).toContainText('Invalid email or password.');
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('');
  await expect(page).toHaveURL('/login');
});

test('visitors are sent to sign in, then back to the page they wanted', async ({ page }) => {
  await page.goto('/student/results');
  await expect(page).toHaveURL('/login');

  await submitSignIn(page, ACCOUNTS.student);
  await expect(page).toHaveURL('/student/results');
});

test('a student who opens a teacher page is sent home', async ({ page }) => {
  await signIn(page.request, ACCOUNTS.student);
  await page.goto('/teacher/lessons');
  await expect(page).toHaveURL('/student');
});

test('signing out ends the session', async ({ page }) => {
  await signIn(page.request, ACCOUNTS.student);
  await page.goto('/student');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/login');

  await page.goto('/student');
  await expect(page).toHaveURL('/login');
  expect((await page.request.get('/api/v1/auth/me')).status()).toBe(401);
});

test('a new account must replace its temporary password', async ({ page, requestAs }) => {
  const account = {
    firstName: 'Nina',
    lastName: 'New',
    email: `${unique('nina').replace(' ', '-')}@e2e.test`,
    role: 'student',
    password: 'temporary-password',
  };
  const admin = await requestAs('admin');
  expect((await admin.post('/api/v1/users', { data: account })).status()).toBe(201);

  await page.goto('/login');
  await submitSignIn(page, account);
  await expect(page).toHaveURL('/change-password');
  // Going around it doesn't work.
  await page.goto('/student');
  await expect(page).toHaveURL('/change-password');

  await page.getByLabel('Temporary password').fill(account.password);
  await page.getByLabel('New password', { exact: true }).fill('my-own-password');
  await page.getByLabel('Confirm new password').fill('my-own-password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page).toHaveURL('/student');
});
