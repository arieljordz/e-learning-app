const listeners = new Set();
let registration = null;
let updateReady = false;

export function subscribeToUpdate(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether a newer version of the app is stored and waiting to be used. */
export const isUpdateReady = () => updateReady;

function checkForUpdate() {
  // Without an active worker this is the first install, not an update.
  updateReady = Boolean(registration.waiting && registration.active);
  listeners.forEach((listener) => listener());
}

/** Switch to the waiting version. Other open tabs keep what they show until reloaded. */
export function applyUpdate() {
  const reload = () => window.location.reload();
  // Another tab may have switched already.
  if (!registration?.waiting) {
    reload();
    return;
  }
  navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
  registration.waiting.postMessage('use-new-version');
}

function follow(worker) {
  worker?.addEventListener('statechange', () => {
    // Later states mean another tab switched to it; this tab still needs a reload.
    if (worker.state === 'installed') checkForUpdate();
  });
}

/**
 * Register the service worker (public/sw.js), which opens the app while the
 * server sleeps. The app works without it, so a failure is only logged.
 */
export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', async () => {
    try {
      registration = await navigator.serviceWorker.register('/sw.js');
    } catch (error) {
      console.warn('Service worker registration failed.', error);
      return;
    }
    checkForUpdate();
    follow(registration.installing);
    registration.addEventListener('updatefound', () => follow(registration.installing));
  });
}
