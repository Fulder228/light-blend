/** Theme switching, shared by the landing page and the editor. */
const KEY = 'lb-theme';

export function applyTheme(theme, { persist = true } = {}) {
  document.documentElement.dataset.theme = theme;
  if (persist) {
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      /* private mode: theme just will not persist */
    }
  }
  window.dispatchEvent(new CustomEvent('lb:theme', { detail: { theme } }));
}

export function toggleTheme() {
  applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
}

export function initTheme() {
  let saved = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    saved = null;
  }
  applyTheme(saved === 'light' ? 'light' : 'dark', { persist: false });
  bindThemeToggles();
}

export function bindThemeToggles(root = document) {
  const buttons = [...root.querySelectorAll('[data-theme-toggle]')];

  const sync = () => {
    const dark = document.documentElement.dataset.theme !== 'light';
    const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
    buttons.forEach((button) => {
      button.setAttribute('aria-label', label);
      button.setAttribute('title', label);
    });
  };

  buttons.forEach((button) => button.addEventListener('click', toggleTheme));
  window.addEventListener('lb:theme', sync);
  sync();
}
