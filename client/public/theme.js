// Runs before the page is drawn, so it never flashes in the wrong colors. A separate
// file because the content security policy blocks inline scripts. The app takes over
// in src/features/appearance/theme.js: keep the storage key and values the same.
(function () {
  var saved = null;
  try {
    saved = localStorage.getItem('theme');
  } catch {
    // Storage is blocked; follow the device.
  }
  var dark =
    saved === 'dark' || (saved !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
