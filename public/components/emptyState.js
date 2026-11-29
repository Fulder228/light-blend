/** Helpful empty state over the viewport when the scene has no shapes. */
import { store } from '../engine/store.js';
import { iconSvg } from './icons.js';

export function mountEmptyState() {
  const host = document.getElementById('vp-center');
  if (!host) return;

  const sync = () => {
    const isEmpty = store.state.objects.length === 0;
    if (!isEmpty) {
      if (host.firstElementChild) host.innerHTML = '';
      return;
    }
    if (host.querySelector('.vp-empty')) return;

    host.innerHTML = `
      <div class="vp-empty">
        <p class="vp-empty__title">${iconSvg('cube', 18)} Start with a shape</p>
        <p>Pick a primitive from the left rail. Everything you add can be moved, coloured and undone.</p>
        <div class="vp-empty__row">
          <button class="btn btn--sm btn--accent" type="button" data-action="add-shape" data-shape="cube">Add a cube</button>
          <button class="btn btn--sm" type="button" data-action="add-shape" data-shape="ball">Ball</button>
          <button class="btn btn--sm" type="button" data-action="add-shape" data-shape="ring">Ring</button>
          <button class="btn btn--sm btn--quiet" type="button" data-action="toggle-starters">Or open a starter scene</button>
        </div>
      </div>`;
  };

  store.on('scene:change', sync);
  sync();
}
