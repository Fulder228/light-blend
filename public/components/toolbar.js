/** Left rail: shapes, transform tools and object actions. */
import { SHAPES, SHAPE_ORDER } from '../engine/objects.js';
import { store } from '../engine/store.js';
import * as history from '../engine/history.js';
import { iconSvg } from './icons.js';

const TOOLS = [
  { key: 'move', label: 'Move', icon: 'move', hint: 'Move (1)', shortcut: '1' },
  { key: 'rotate', label: 'Rotate', icon: 'rotate', hint: 'Rotate (2)', shortcut: '2' },
  { key: 'scale', label: 'Scale', icon: 'scale', hint: 'Scale (3)', shortcut: '3' },
];

export function mountToolbar() {
  const grid = document.getElementById('shape-grid');
  grid.innerHTML = SHAPE_ORDER.map(
    (type) => `
      <button class="rail-btn" type="button" data-action="add-shape" data-shape="${type}"
        aria-label="Add ${SHAPES[type].label}" title="Add ${SHAPES[type].label}">
        ${iconSvg(SHAPES[type].icon, 21)}<span>${SHAPES[type].label}</span>
      </button>`
  ).join('');

  const seg = document.getElementById('tool-seg');
  seg.innerHTML = TOOLS.map(
    (tool) => `
      <button type="button" data-action="set-tool" data-tool="${tool.key}"
        aria-pressed="${store.state.tool === tool.key}"
        aria-label="${tool.hint}" title="${tool.hint}" aria-keyshortcuts="${tool.shortcut}">
        ${iconSvg(tool.icon, 17)}<span>${tool.label}</span>
      </button>`
  ).join('');

  const actions = document.getElementById('object-actions');
  actions.innerHTML = `
    <button class="act" type="button" data-action="duplicate" title="Duplicate (D)" aria-label="Duplicate (D)" aria-keyshortcuts="D">
      ${iconSvg('duplicate', 14)}<span>Duplicate</span>
    </button>
    <button class="act" type="button" data-action="group" title="Group (G)" aria-label="Group (G)" aria-keyshortcuts="G">
      ${iconSvg('group', 14)}<span>Group</span>
    </button>
    <button class="act" type="button" data-action="ungroup" title="Ungroup (Shift+G)" aria-label="Ungroup (Shift+G)" aria-keyshortcuts="Shift+G">
      ${iconSvg('ungroup', 14)}<span>Ungroup</span>
    </button>
    <button class="act" type="button" data-action="delete" title="Delete (Delete)" aria-label="Delete (Delete)" aria-keyshortcuts="Delete">
      ${iconSvg('trash', 14)}<span>Delete</span>
    </button>
    <button class="act" type="button" data-action="undo" title="Undo (Ctrl+Z)" aria-label="Undo (Ctrl+Z)" aria-keyshortcuts="Control+Z">
      ${iconSvg('undo', 14)}<span>Undo</span>
    </button>
    <button class="act" type="button" data-action="redo" title="Redo (Ctrl+Y)" aria-label="Redo (Ctrl+Y)" aria-keyshortcuts="Control+Y">
      ${iconSvg('redo', 14)}<span>Redo</span>
    </button>
    <button class="act" type="button" data-action="frame-selection" title="Frame selection (F)" aria-label="Frame selection (F)" aria-keyshortcuts="F">
      ${iconSvg('frame', 14)}<span>Frame</span>
    </button>
  `;

  const selectableActions = ['duplicate', 'group', 'ungroup', 'delete'];
  const sync = () => {
    seg.querySelectorAll('[data-tool]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.tool === store.state.tool));
    });

    const hasSelection = store.state.selection.length > 0;
    actions.querySelectorAll('[data-action]').forEach((button) => {
      if (selectableActions.includes(button.dataset.action)) button.disabled = !hasSelection;
    });
    actions.querySelector('[data-action="undo"]').disabled = !history.canUndo();
    actions.querySelector('[data-action="redo"]').disabled = !history.canRedo();
  };

  store.on('tool:change', sync);
  store.on('selection:change', sync);
  store.on('scene:change', sync);
  store.on('history:change', sync);
  sync();
}
