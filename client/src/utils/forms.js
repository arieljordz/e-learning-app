/**
 * Convert Zod issues (client-side) or API VALIDATION_ERROR details
 * ({ path, message }[]) into { fieldName: firstMessage }.
 */
export function toFieldErrors(issues = []) {
  const errors = {};
  for (const issue of issues) {
    const path = Array.isArray(issue.path) ? issue.path.join('.') : issue.path;
    if (path && !errors[path]) errors[path] = issue.message;
  }
  return errors;
}

/** The day of an ISO timestamp in the user's locale, with the month in words. */
export const formatLongDate = (value) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(new Date(value));

/** Format an ISO timestamp in the user's locale (storage is UTC). */
export function formatDateTime(value) {
  if (!value) return '-';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  );
}
