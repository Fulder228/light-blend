/** Scene light slice: key light, fill light and shadow softness. */
import { store, DEFAULT_LIGHTING } from '../engine/store.js';
import { begin, end, record } from '../engine/history.js';

const FIELDS = [
  { key: 'key', label: 'Key light', min: 0, max: 5, step: 0.05, format: (value) => Number(value).toFixed(2) },
  { key: 'fill', label: 'Fill light', min: 0, max: 2, step: 0.05, format: (value) => Number(value).toFixed(2) },
  {
    key: 'softness',
    label: 'Shadow softness',
    min: 0,
    max: 1,
    step: 0.01,
    format: (value) => `${Math.round(value * 100)}%`,
  },
];

export function mountLightPanel() {
  const panel = document.getElementById('light');
  const body = document.getElementById('light-body');
  if (!panel || !body) return;

  body.innerHTML = `
    ${FIELDS.map(
      (field) => `
      <div class="field">
        <div class="field__head">
          <span>${field.label}</span>
          <span class="field__value" id="light-${field.key}-val"></span>
        </div>
        <input class="range" id="light-${field.key}" data-light="${field.key}" type="range"
          min="${field.min}" max="${field.max}" step="${field.step}" value="${store.state.lighting[field.key]}"
          aria-label="${field.label}" />
      </div>`
    ).join('')}
    <p class="look__hint">
      The key light makes the highlights. The fill keeps the shadow side from going black.
      Softness fades the contact shadow under every shape.
    </p>
    <button class="btn btn--sm btn--quiet" type="button" data-light-reset>Reset light</button>
  `;

  const sync = () => {
    FIELDS.forEach((field) => {
      const value = store.state.lighting[field.key];
      const input = body.querySelector(`#light-${field.key}`);
      if (input && document.activeElement !== input) input.value = String(value);
      const label = body.querySelector(`#light-${field.key}-val`);
      if (label) label.textContent = field.format(value);
    });
  };

  // A slider drag becomes one undo step, like every other gesture in the app.
  body.addEventListener('input', (event) => {
    const input = event.target.closest('[data-light]');
    if (!input) return;
    begin();
    store.state.lighting[input.dataset.light] = Number(input.value);
    store.emit('lighting:change');
  });

  body.addEventListener('change', () => end());

  body.addEventListener('click', (event) => {
    if (!event.target.closest('[data-light-reset]')) return;
    record(() => {
      store.state.lighting = { ...DEFAULT_LIGHTING };
      store.emit('lighting:change');
    });
    sync();
  });

  store.on('lighting:change', sync);

  store.on('light:change', ({ open }) => {
    panel.dataset.open = String(open);
    panel.setAttribute('aria-hidden', String(!open));
    document.querySelectorAll('[data-action="toggle-light"][aria-controls="light"]').forEach((button) => {
      button.setAttribute('aria-expanded', String(open));
    });
  });

  sync();
}
