// Theme handling for SentinelX (Light pre-merge theme is default; Dark mode via toggle)
(function () {
  'use strict';

  const STORAGE_KEY = 'sentinelx-theme';

  function readTheme() {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* storage unavailable: theme just won't persist */
    }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
  }

  // Apply immediately (script runs in <head>) to avoid a dark -> light flash
  applyTheme(readTheme());

  document.addEventListener('DOMContentLoaded', function () {
    const toggle = document.getElementById('toggle-theme');
    if (!toggle) return;

    // Checked = Dark mode on
    toggle.checked = readTheme() === 'dark';

    toggle.addEventListener('change', function () {
      const theme = toggle.checked ? 'dark' : 'light';
      applyTheme(theme);
      saveTheme(theme);
    });
  });
})();
