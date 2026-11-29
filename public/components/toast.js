/** Small friendly messages, announced politely to screen readers. */
let host = null;

export function toast(message, { tone = 'info', duration = 3600 } = {}) {
  if (!host) host = document.getElementById('toasts');
  if (!host) return;

  // Two strokes in a row can raise the same warning; one copy says it clearly.
  const shown = [...host.children].some((child) => child.textContent === message);
  if (shown) return;

  const el = document.createElement('div');
  el.className = `toast${tone === 'error' ? ' toast--error' : ''}`;
  el.textContent = message;
  host.appendChild(el);

  while (host.children.length > 3) host.firstElementChild?.remove();

  window.setTimeout(() => {
    el.style.transition = 'opacity 200ms ease, transform 200ms ease';
    el.style.opacity = '0';
    el.style.transform = 'translate(-12px, 12px)';
    window.setTimeout(() => el.remove(), 220);
  }, duration);
}
