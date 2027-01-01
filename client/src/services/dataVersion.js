/*
 * Every API answer names the restore its data comes from. When that changes while
 * the app is open, a backup was restored and what is on the screen is outdated.
 */
const listeners = new Set();
let current = null;
let replaced = false;

/** @param {string | undefined} version the X-Data-Version header of an answer */
export function noteDataVersion(version) {
  if (!version) return;
  current ??= version;
  if (version === current || replaced) return;
  replaced = true;
  listeners.forEach((listener) => listener());
}

export const isDataReplaced = () => replaced;

export function subscribeToDataVersion(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
