/** Starter scenes slice: four ready-made scenes a beginner can open in a click. */
import { store } from '../engine/store.js';
import { STARTERS } from '../engine/starters.js';
import { loadStarter } from './actions.js';
import { iconSvg } from './icons.js';

export function mountStartersPanel() {
  const panel = document.getElementById('starters');
  const body = document.getElementById('starters-body');
  if (!panel || !body) return;

  body.innerHTML = `
    <p class="starters__note" data-starters-note hidden>
      A lesson is in progress, and a starter would replace the scene you are building.
      Finish the lesson, or choose “Back to all lessons”, then open one.
    </p>
    <div class="starters">
      ${STARTERS.map(
        (starter) => `
        <button type="button" class="starter" data-starter="${starter.id}">
          <span class="starter__art" aria-hidden="true">${iconSvg(starter.icon, 20)}</span>
          <span class="starter__text">
            <b>${starter.name}</b>
            <small>${starter.blurb}</small>
          </span>
        </button>`
      ).join('')}
    </div>
    <p class="look__hint">
      Loading a scene replaces what is in the workspace. Ctrl+Z brings the old scene back,
      and the new one can be edited, animated, saved and exported like any other.
    </p>
  `;

  body.addEventListener('click', (event) => {
    const button = event.target.closest('[data-starter]');
    if (button) loadStarter(button.dataset.starter);
  });

  const cards = [...body.querySelectorAll('[data-starter]')];
  const note = body.querySelector('[data-starters-note]');

  const syncAvailability = () => {
    const locked = store.state.mode === 'guided' && !!store.state.activeLesson;
    cards.forEach((button) => {
      button.disabled = locked;
    });
    note.hidden = !locked;
  };

  store.on('lesson:change', syncAvailability);
  store.on('mode:change', syncAvailability);
  syncAvailability();

  store.on('starters:change', ({ open }) => {
    panel.dataset.open = String(open);
    panel.setAttribute('aria-hidden', String(!open));
    document.querySelectorAll('[data-action="toggle-starters"][aria-controls="starters"]').forEach((button) => {
      button.setAttribute('aria-expanded', String(open));
    });
  });
}
