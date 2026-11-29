/**
 * Add object slice: every primitive and every ready-made object in one
 * searchable, thumbnail grid.
 *
 * Both groups come from the engine: shapes from `objects.js`, assemblies from
 * `library.js`, so a new object only has to be added to one place.
 */
import { store } from '../engine/store.js';
import { SHAPES, SHAPE_ORDER } from '../engine/objects.js';
import { READY_OBJECTS } from '../engine/library.js';
import { addObject, addShape, toggleLibrary } from './actions.js';
import { iconSvg } from './icons.js';

function shapeEntries() {
  return SHAPE_ORDER.map((type) => ({
    kind: 'shape',
    id: type,
    name: SHAPES[type].label,
    icon: SHAPES[type].icon,
    keywords: SHAPES[type].words || '',
  }));
}

function objectEntries() {
  return READY_OBJECTS.map((object) => ({
    kind: 'object',
    id: object.id,
    name: object.name,
    icon: object.icon,
    keywords: object.keywords || '',
  }));
}

function matches(entry, query) {
  if (!query) return true;
  const haystack = `${entry.name} ${entry.keywords}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

const tile = (entry) => `
  <button class="lib__tile" type="button" data-add-kind="${entry.kind}" data-add-id="${entry.id}"
    title="Add ${entry.name}">
    <span class="lib__art" aria-hidden="true">${iconSvg(entry.icon, 26)}</span>
    <span class="lib__name">${entry.name}</span>
  </button>`;

const group = (heading, entries) => `
  <section class="lib__group">
    <h3 class="lib__head">${heading}<span class="lib__count">${entries.length}</span></h3>
    <div class="lib__grid">${entries.map(tile).join('')}</div>
  </section>`;

export function mountLibraryPanel() {
  const panel = document.getElementById('library');
  const body = document.getElementById('library-body');
  const slot = document.getElementById('library-search-slot');
  if (!panel || !body || !slot) return;

  const shapes = shapeEntries();
  const objects = objectEntries();

  // The search sits in the sticky header, so it stays reachable while the grid
  // scrolls underneath it.
  slot.innerHTML = `
    <label class="lib-search">
      <span class="lib-search__icon" aria-hidden="true">${iconSvg('search', 15)}</span>
      <input type="search" id="library-search" placeholder="Search — tree, star, table…" autocomplete="off" />
      <span class="sr-only">Search objects</span>
    </label>`;

  body.innerHTML = `
    <div class="lib" id="library-list"></div>
    <p class="look__hint" id="library-hint">
      Ready-made objects arrive as one group, so they move, turn and scale together.
      Ungroup one to restyle a single part.
    </p>`;

  const input = slot.querySelector('#library-search');
  const list = body.querySelector('#library-list');
  const hint = body.querySelector('#library-hint');

  const render = () => {
    const query = input.value.trim();
    const shapeHits = shapes.filter((entry) => matches(entry, query));
    const objectHits = objects.filter((entry) => matches(entry, query));

    if (!shapeHits.length && !objectHits.length) {
      list.innerHTML = `
        <p class="lib__empty">
          Nothing matches “${query.replace(/[<>&]/g, '')}”. Try tree, star, table or ball.
        </p>`;
      hint.hidden = true;
      return;
    }

    list.innerHTML = [
      shapeHits.length ? group('Basic shapes', shapeHits) : '',
      objectHits.length ? group('Ready-made', objectHits) : '',
    ].join('');
    hint.hidden = Boolean(query);
  };

  input.addEventListener('input', render);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      toggleLibrary(false);
    } else if (event.key === 'Enter') {
      // Enter adds the first match, so the panel works from the keyboard alone.
      const first = list.querySelector('[data-add-id]');
      if (first) {
        event.preventDefault();
        first.click();
      }
    }
  });

  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-add-kind]');
    if (!button) return;
    if (button.dataset.addKind === 'shape') addShape(button.dataset.addId);
    else addObject(button.dataset.addId);
  });

  render();

  store.on('library:change', ({ open }) => {
    // Closing hides the panel, which would strand focus inside it; hand it back
    // to the rail button that opened it.
    const stranded = !open && (panel.contains(document.activeElement) || document.activeElement === document.body);
    panel.dataset.open = String(open);
    panel.setAttribute('aria-hidden', String(!open));
    const toggle = document.querySelector('[data-action="toggle-library"][aria-controls="library"]');
    if (toggle) {
      toggle.setAttribute('aria-expanded', String(open));
      if (stranded) toggle.focus();
    }
    if (open) {
      input.value = '';
      render();
      // The slice fades in through a visibility transition, and a hidden input
      // cannot take focus, so wait for the panel to be visible first.
      window.setTimeout(() => {
        if (store.state.libraryOpen) input.focus();
      }, 240);
    }
  });
}
