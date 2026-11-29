/**
 * Object list slice: select, rename and hide the scene's top-level objects.
 * Groups count as one object here, the same way the counter and the assistant
 * count them.
 */
import { store } from '../engine/store.js';
import { allNodes, findEntry, setSelection, sync } from '../engine/scene.js';
import { SHAPES } from '../engine/objects.js';
import * as history from '../engine/history.js';
import { iconSvg } from './icons.js';

function esc(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Ids hidden directly or by a hidden group above them. */
function hiddenIds() {
  const hidden = new Set();
  const walk = (list, inherited) => {
    list.forEach((node) => {
      const isHidden = inherited || node.visible === false;
      if (isHidden) hidden.add(node.id);
      if (node.children?.length) walk(node.children, isHidden);
    });
  };
  walk(store.state.objects, false);
  return hidden;
}

/** Trim a typed name and keep it unique without silently dropping it. */
function cleanName(raw, node) {
  const base = String(raw).replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!base) return node.name;
  const taken = new Set(allNodes().filter((entry) => entry !== node).map((entry) => entry.name));
  if (!taken.has(base)) return base;
  let index = 2;
  while (taken.has(`${base} ${index}`)) index += 1;
  return `${base} ${index}`;
}

export function mountOutlinerPanel() {
  const panel = document.getElementById('outliner');
  const body = document.getElementById('outliner-body');
  if (!panel || !body) return;

  const row = (node) => {
    const selected = store.state.selection.includes(node.id);
    const hidden = node.visible === false;
    const isGroup = node.type === 'group';
    const icon = iconSvg(isGroup ? 'group' : SHAPES[node.type]?.icon ?? 'help', 16);
    const meta = isGroup
      ? `${node.children?.length ?? 0} ${node.children?.length === 1 ? 'part' : 'parts'}`
      : SHAPES[node.type]?.label ?? node.type;

    return `
      <li class="outliner__row${selected ? ' is-selected' : ''}${hidden ? ' is-hidden' : ''}">
        <button class="outliner__eye" type="button" data-hide="${node.id}"
          aria-pressed="${!hidden}" aria-label="${hidden ? 'Show' : 'Hide'} ${esc(node.name)}"
          title="${hidden ? 'Show' : 'Hide'} ${esc(node.name)}">${iconSvg(hidden ? 'eyeOff' : 'eye', 15)}</button>
        <button class="outliner__name" type="button" data-pick="${node.id}">
          <span class="outliner__icon" aria-hidden="true">${icon}</span>
          <span class="outliner__label">${esc(node.name)}</span>
          <span class="outliner__meta">${esc(meta)}</span>
        </button>
        <button class="outliner__rename" type="button" data-rename="${node.id}"
          aria-label="Rename ${esc(node.name)}" title="Rename">${iconSvg('pencil', 14)}</button>
      </li>`;
  };

  /** The row control that has keyboard focus, so a re-render can keep it there. */
  const focusedControl = () => {
    const el = document.activeElement;
    const key = ['hide', 'pick', 'rename'].find((name) => el.dataset?.[name]);
    return key ? { key, id: el.dataset[key] } : null;
  };

  // A re-render replaces every row, so focus the same control again afterwards.
  const render = (focus = focusedControl()) => {
    const nodes = store.state.objects;
    if (!nodes.length) {
      body.innerHTML = `
        <p class="outliner__empty">
          Nothing in the scene yet. Add a shape from the left rail, or open a starter scene.
        </p>`;
      return;
    }

    body.innerHTML = `
      <ul class="outliner">${nodes.map(row).join('')}</ul>
      <p class="look__hint">
        Click a name to select it — Shift-click adds to the selection. The eye hides an object
        from the stage and from exports; it stays in this list. Hidden objects can be shown again
        or undone with Ctrl+Z.
      </p>`;

    if (focus) body.querySelector(`[data-${focus.key}="${focus.id}"]`)?.focus();
  };

  const toggleVisible = (id) => {
    const node = findEntry(id)?.node;
    if (!node) return;

    history.record(() => {
      node.visible = node.visible === false;
    });
    sync();
    store.emit('scene:change');

    // A hidden shape must not keep a selection outline floating in the stage.
    const hidden = hiddenIds();
    const visible = store.state.selection.filter((selected) => !hidden.has(selected));
    if (visible.length !== store.state.selection.length) setSelection(visible);
  };

  const startRename = (id) => {
    const entry = findEntry(id);
    const nameButton = body.querySelector(`[data-pick="${id}"]`);
    if (!entry || !nameButton) return;

    const input = document.createElement('input');
    input.className = 'outliner__input';
    input.type = 'text';
    input.dataset.inlineEdit = '';
    input.maxLength = 40;
    input.value = entry.node.name;
    input.setAttribute('aria-label', 'Object name');

    let done = false;
    const finish = (commit) => {
      if (done) return;
      done = true;
      if (commit) {
        const next = cleanName(input.value, entry.node);
        if (next !== entry.node.name) {
          history.record(() => {
            entry.node.name = next;
          });
          store.emit('scene:change');
        }
      }
      render({ key: 'pick', id });
    };

    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        finish(true);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        finish(false);
      }
    });
    input.addEventListener('blur', () => finish(true));

    nameButton.replaceWith(input);
    input.focus();
    input.select();
  };

  body.addEventListener('click', (event) => {
    const hide = event.target.closest('[data-hide]');
    if (hide) {
      toggleVisible(hide.dataset.hide);
      return;
    }

    const rename = event.target.closest('[data-rename]');
    if (rename) {
      startRename(rename.dataset.rename);
      return;
    }

    const pick = event.target.closest('[data-pick]');
    if (!pick) return;
    const id = pick.dataset.pick;
    if (event.shiftKey) {
      const current = store.state.selection;
      setSelection(current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]);
    } else {
      setSelection([id]);
    }
  });

  store.on('scene:change', () => render());
  store.on('selection:change', () => render());
  store.on('outliner:change', ({ open }) => {
    // Closing hides the panel, which would strand focus on its now-invisible
    // rows: hand focus back to the top-bar button that opens it.
    const stranded = !open && (panel.contains(document.activeElement) || document.activeElement === document.body);
    panel.dataset.open = String(open);
    panel.setAttribute('aria-hidden', String(!open));
    const toggle = document.querySelector('[data-action="toggle-outliner"][aria-controls="outliner"]');
    if (toggle) {
      toggle.setAttribute('aria-expanded', String(open));
      if (stranded) toggle.focus();
    }
    if (open) render();
  });

  render();
}
