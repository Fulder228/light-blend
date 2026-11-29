/** Top bar readouts: object count, selection name and the colour chip. */
import { store } from '../engine/store.js';
import { findEntry } from '../engine/scene.js';

export function mountTopbar() {
  const count = document.getElementById('obj-count');
  const selected = document.getElementById('vp-selected');
  const swatch = document.getElementById('look-swatch');
  const modeButtons = [...document.querySelectorAll('[data-mode]')];

  const sync = () => {
    // count top-level objects: a group is one object, not its children too
    count.textContent = String(store.state.objects.length);

    const ids = store.state.selection;
    if (!ids.length) {
      selected.textContent = 'Nothing selected';
    } else if (ids.length === 1) {
      const node = findEntry(ids[0])?.node;
      selected.textContent = node ? node.name : 'One shape';
    } else {
      selected.textContent = `${ids.length} shapes`;
    }

    const node = ids.length ? findEntry(ids[0])?.node : null;
    if (swatch) {
      swatch.style.setProperty('--swatch', node && node.type !== 'group' ? node.color : 'var(--text-faint)');
    }
  };

  const syncMode = () => {
    modeButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String((button.dataset.mode === 'free') === (store.state.mode === 'free')));
    });
  };

  store.on('scene:change', sync);
  store.on('selection:change', sync);
  store.on('mode:change', syncMode);
  sync();
  syncMode();
}
