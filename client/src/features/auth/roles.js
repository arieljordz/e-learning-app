export const ROLE_LABELS = Object.freeze({
  admin: 'Admin',
  teacher: 'Teacher',
  student: 'Student',
});

/** Landing route for each role after sign-in. */
export function homePathFor(role) {
  return ROLE_LABELS[role] ? `/${role}` : '/';
}
