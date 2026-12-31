import { useSyncExternalStore } from 'react';

/**
 * Installing the site as an app. Chrome and Edge send `beforeinstallprompt` when
 * it can be installed; the event is kept so a button can open their dialog later.
 * iPhones and iPads have no such event: people install from the Share menu.
 */
const listeners = new Set();
let promptEvent = null;
let installed = false;

function update(changes) {
  if ('promptEvent' in changes) promptEvent = changes.promptEvent;
  if ('installed' in changes) installed = changes.installed;
  listeners.forEach((listener) => listener());
}

/** Call once at startup, before drawing: the browser sends the event only once. */
export function watchInstall() {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Our button replaces the browser's own banner on phones.
    event.preventDefault();
    update({ promptEvent: event, installed: false });
  });
  window.addEventListener('appinstalled', () => update({ promptEvent: null, installed: true }));
}

const isRunningAsApp = () =>
  window.navigator.standalone === true ||
  Boolean(window.matchMedia?.('(display-mode: standalone)').matches);

function isAppleMobile() {
  const { userAgent, maxTouchPoints } = window.navigator;
  // iPads say they are a Mac, but no Mac has a touch screen.
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

function getInstallMethod() {
  if (installed || isRunningAsApp()) return null;
  if (promptEvent) return 'prompt';
  return isAppleMobile() ? 'share-menu' : null;
}

/** Open the browser's install dialog. Each event can be used only once. */
export async function promptInstall() {
  const event = promptEvent;
  if (!event) return;
  update({ promptEvent: null });
  try {
    await event.prompt();
  } catch (error) {
    console.warn('The install dialog could not open.', error);
  }
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * How this browser can install the app now: 'prompt', 'share-menu', or null when
 * it can't or the app is already open as one.
 */
export const useInstallMethod = () => useSyncExternalStore(subscribe, getInstallMethod);
