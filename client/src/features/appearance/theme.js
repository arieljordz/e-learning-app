import { useSyncExternalStore } from 'react';

/**
 * Light or dark appearance. The choice is kept on this device only: 'light',
 * 'dark', or 'system' (nothing stored) to follow the device. The colors are in
 * index.css; public/theme.js sets the first theme before the page is drawn.
 */
const KEY = 'theme';
/** Browser bar colors on phones: the surface color of each theme in index.css. */
const BAR_COLORS = { light: '#ffffff', dark: '#18223a' };
const listeners = new Set();
const deviceQuery = () => window.matchMedia?.('(prefers-color-scheme: dark)');

function readPreference() {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
}

let preference = readPreference();

function apply() {
  const dark = preference === 'system' ? deviceQuery()?.matches : preference === 'dark';
  const theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR_COLORS[theme]);
  listeners.forEach((listener) => listener());
}

/** @param {'light' | 'dark' | 'system'} next */
export function setThemePreference(next) {
  preference = next;
  try {
    if (next === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
  } catch {
    // Storage is blocked; the choice lasts until the page closes.
  }
  apply();
}

/** Follow changes made by the device or in another tab. Call once at startup. */
export function startTheme() {
  apply();
  deviceQuery()?.addEventListener('change', apply);
  window.addEventListener('storage', (event) => {
    if (event.key !== KEY && event.key !== null) return;
    preference = readPreference();
    apply();
  });
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The person's choice, and whether the page is dark now. */
export function useTheme() {
  return {
    preference: useSyncExternalStore(subscribe, () => preference),
    isDark: useSyncExternalStore(
      subscribe,
      () => document.documentElement.dataset.theme === 'dark',
    ),
  };
}
