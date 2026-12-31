import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import App from './app/App.jsx';
import { startTheme } from './features/appearance/theme.js';
import { watchInstall } from './features/install/installApp.js';
import { registerServiceWorker } from './app/registerServiceWorker.js';
import './index.css';

startTheme();
watchInstall();

// After a new release, an open page may ask for files that no longer exist.
// Reload once to get the new version; not again within 10 seconds, to avoid a loop.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('reloadedAt'));
  if (Date.now() - last < 10_000) return;
  event.preventDefault();
  sessionStorage.setItem('reloadedAt', String(Date.now()));
  window.location.reload();
});

// Not in development, where it would get in the way of live reloading.
if (import.meta.env.PROD) registerServiceWorker();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
