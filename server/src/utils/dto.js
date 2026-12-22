/** Public reference to a populated user: id and display name only, never the email. */
export function toPersonRef(user) {
  if (!user) return null;
  return { id: String(user._id), name: `${user.firstName} ${user.lastName}` };
}
