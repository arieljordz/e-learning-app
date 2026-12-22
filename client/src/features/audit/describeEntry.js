/** Who did it, plus the relevant detail for the action. */
export function describeEntry(entry) {
  const meta = entry.metadata ?? {};
  let who;
  if (entry.actor) who = `${entry.actor.name} (${entry.actor.email})`;
  else if (entry.action === 'auth.login_failed') who = 'Unknown account';
  else who = 'System (setup script)';

  if (entry.action === 'auth.login_failed' && meta.email)
    return `${who}, email used: ${meta.email}`;
  if (entry.action === 'user.created' && meta.email)
    return `${who}, created ${meta.email} (${meta.role})`;
  // Class, subject, lesson, and quiz events carry the title at the time of the action.
  if (meta.title) return `${who}, ${meta.title}`;
  return who;
}
