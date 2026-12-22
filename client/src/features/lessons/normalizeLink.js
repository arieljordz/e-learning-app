/**
 * Clean up a typed link: "example.com" becomes "https://example.com", and
 * "me@example.com" becomes a mailto link. Returns null for anything the
 * server would strip (javascript:, relative paths, ...).
 */
export function normalizeLink(input) {
  const value = input.trim();
  if (!value || /\s/.test(value)) return null;
  if (/^mailto:[^@]+@[^@]+$/i.test(value)) return value;
  if (/^[^@/:]+@[^@/:]+\.[^@/:]+$/.test(value)) return `mailto:${value}`;

  const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  if (!URL.canParse(candidate)) return null;
  const { hostname, username } = new URL(candidate);
  return !username && (hostname.includes('.') || hostname === 'localhost') ? candidate : null;
}
