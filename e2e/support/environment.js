/** The sleeping-server test starts a second server, on its own port. */
export const PORT = Number(process.env.E2E_PORT ?? 5100);
export const BASE_URL = `http://localhost:${PORT}`;

const PASSWORD = 'e2e-only-password';

/** Accounts in the throwaway test database. They exist nowhere else. */
export const ACCOUNTS = {
  admin: { firstName: 'Ada', lastName: 'Admin', email: 'admin@e2e.test' },
  teacher: { firstName: 'Tess', lastName: 'Teacher', email: 'teacher@e2e.test' },
  otherTeacher: { firstName: 'Omar', lastName: 'Teacher', email: 'other-teacher@e2e.test' },
  student: { firstName: 'Sam', lastName: 'Student', email: 'student@e2e.test' },
  otherStudent: { firstName: 'Olga', lastName: 'Student', email: 'other-student@e2e.test' },
};

const ROLES = {
  admin: 'admin',
  teacher: 'teacher',
  otherTeacher: 'teacher',
  student: 'student',
  otherStudent: 'student',
};

for (const [name, account] of Object.entries(ACCOUNTS)) {
  Object.assign(account, { role: ROLES[name], password: PASSWORD });
}
