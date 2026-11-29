/**
 * Every user-facing action in one place, so the rail, the top bar, the
 * timeline and the keyboard all run the same code path.
 */
import { store } from '../engine/store.js';
import { SHAPES } from '../engine/objects.js';
import { readyObject } from '../engine/library.js';
import * as scene from '../engine/scene.js';
import * as history from '../engine/history.js';
import { frameBox } from '../engine/viewport.js';
import { savePng, saveGlb } from '../engine/exporters.js';
import { saveGif } from '../engine/gif.js';
import { applyStarter } from '../engine/starters.js';
import {
  addKeyframe as keyframeSelection,
  deleteKeyframe as removeKeysAt,
  hasKeys,
  keysAtFrame,
  setKeyframeEasing,
  togglePlayback,
} from '../engine/animation.js';
import { EASINGS } from '../engine/easing.js';
import { PRESETS, applyPreset as writePreset } from '../engine/presets.js';
import { saveProject, pickProjectFile, loadProjectFile } from '../engine/project.js';
import { setMode as setWorkspaceMode } from '../lessons/progress.js';
import { showPanelTab } from './panels.js';
import { toast } from './toast.js';

/* --- scene ---------------------------------------------------------------- */

export function addShape(type) {
  if (!SHAPES[type]) return;
  history.record(() => scene.addShape(type));
  toast(`${SHAPES[type].label} added. Drag a coloured arrow to move it.`);
}

/** Add a ready-made object as one group of primitives. */
export function addObject(id) {
  const object = readyObject(id);
  if (!object) return;
  const group = history.record(() => scene.addAssembly(object.name, object.build()));
  if (!group) {
    toast('That object could not be added.', { tone: 'error' });
    return;
  }
  const parts = group.children.length;
  toast(
    `${object.name} added — ${parts} ${parts === 1 ? 'part' : 'parts'} in one group. Ctrl+Z removes it.`
  );
}

export function setTool(tool) {
  if (store.state.tool === tool) return;
  store.state.tool = tool;
  store.emit('tool:change', { tool });
}

export function duplicate() {
  const count = history.record(() => scene.duplicateSelection());
  if (!count) {
    toast('Select a shape first, then duplicate it.');
    return;
  }
  toast(count === 1 ? 'Shape duplicated.' : `${count} shapes duplicated.`);
}

export function removeSelected() {
  const count = history.record(() => scene.deleteSelection());
  if (!count) {
    toast('Nothing is selected to delete.');
    return;
  }
  toast(count === 1 ? 'Shape deleted. Ctrl+Z brings it back.' : `${count} shapes deleted.`);
}

export function group() {
  const result = history.record(() => scene.groupSelection());
  if (!result.ok) {
    toast('Pick two or more shapes to group them. Shift-click adds to the selection.');
    return;
  }
  toast(`${result.name} created. Moving it moves every shape inside.`);
}

export function ungroup() {
  const result = history.record(() => scene.ungroupSelection());
  if (!result.ok) {
    toast('Select a group first, then press Ungroup. Its shapes become free again.');
    return;
  }
  toast(
    result.count === 1
      ? 'Group opened. The shape keeps its place and is free again.'
      : `Group opened. ${result.count} shapes are free again.`
  );
}

export function undo() {
  if (!history.undo()) toast('Nothing to undo yet.');
}

export function redo() {
  if (!history.redo()) toast('Nothing to redo yet.');
}

export function frameAll() {
  frameBox(scene.sceneBox());
  store.flag('framed');
}

export function frameSelection() {
  const box = scene.selectionBox();
  frameBox(box.isEmpty() ? scene.sceneBox() : box);
  store.flag('framed');
}

/* --- slices --------------------------------------------------------------- */

const SLICES = {
  look: 'lookOpen',
  light: 'lightOpen',
  mods: 'modsOpen',
  starters: 'startersOpen',
  library: 'libraryOpen',
  outliner: 'outlinerOpen',
};

/** Only one slice is open at a time; the rail button that opened it wins. */
function setSlice(name) {
  Object.entries(SLICES).forEach(([slice, key]) => {
    const open = slice === name;
    if (store.state[key] === open) return;
    // A slice hides with visibility, so a control inside it would drop focus
    // onto the page body. Remember that before the panel closes itself.
    const panel = document.getElementById(slice);
    const inside = !open && panel?.contains(document.activeElement);
    store.state[key] = open;
    store.emit(`${slice}:change`, { open });
    if (inside) {
      document.querySelector(`[data-action="toggle-${slice}"][aria-controls="${slice}"]`)?.focus();
    }
  });
}

export function toggleLook(force) {
  const next = typeof force === 'boolean' ? force : !store.state.lookOpen;
  setSlice(next ? 'look' : null);
}

export function toggleLight(force) {
  const next = typeof force === 'boolean' ? force : !store.state.lightOpen;
  setSlice(next ? 'light' : null);
}

export function toggleMods(force) {
  const next = typeof force === 'boolean' ? force : !store.state.modsOpen;
  setSlice(next ? 'mods' : null);
}

export function toggleStarters(force) {
  const next = typeof force === 'boolean' ? force : !store.state.startersOpen;
  setSlice(next ? 'starters' : null);
}

export function toggleLibrary(force) {
  const next = typeof force === 'boolean' ? force : !store.state.libraryOpen;
  setSlice(next ? 'library' : null);
}

export function toggleOutliner(force) {
  const next = typeof force === 'boolean' ? force : !store.state.outlinerOpen;
  setSlice(next ? 'outliner' : null);
}

/* --- starters ------------------------------------------------------------- */

export function loadStarter(id) {
  // A starter replaces the whole scene, which would make an open lesson's step
  // checks pass on their own and move the spotlight. Pause them during lessons.
  if (store.state.mode === 'guided' && store.state.activeLesson) {
    toast('Starter scenes are paused during a lesson — go Back to all lessons to open one.');
    return;
  }

  const starter = history.record(() => applyStarter(id));
  if (!starter) {
    toast('That starter scene could not be loaded.', { tone: 'error' });
    return;
  }
  setSlice(null);
  toast(`${starter.name} loaded. Ctrl+Z brings your old scene back.`);
}

/* --- animation ------------------------------------------------------------ */

export function addKeyframe() {
  if (!store.state.selection.length) {
    toast('Select a shape first, then add a keyframe.');
    return;
  }
  const count = history.record(() => keyframeSelection());
  if (!count) {
    toast('No keyframe was added.', { tone: 'error' });
    return;
  }
  const frame = String(store.state.frame);
  toast(count === 1 ? `Keyframe set at frame ${frame}.` : `${count} keyframes set at frame ${frame}.`);
}

/** One-click motion: a preset writes a whole animation onto the selection. */
export function applyPreset(name) {
  const preset = PRESETS[name];
  if (!preset) return;
  if (!store.state.selection.length) {
    toast('Select a shape first, then pick a motion preset.');
    return;
  }
  const count = history.record(() => writePreset(name));
  if (!count) return;
  store.flag('preset');
  toast(
    `${preset.label} added to ${count === 1 ? 'the shape' : `${count} shapes`} — press Space to play. Ctrl+Z removes it.`
  );
}

export function play() {
  if (!hasKeys()) {
    toast('Add a keyframe first — select a shape and press K.');
    return;
  }
  togglePlayback();
}

/* --- keyframe editing ----------------------------------------------------- */

export function deleteKeyframe() {
  const frame = store.state.frame;
  if (!keysAtFrame(frame).length) {
    toast('No keyframe at this frame. Drag the playhead onto a diamond first.');
    return;
  }
  const removed = history.record(() => removeKeysAt(frame));
  if (!removed) return;
  toast(
    removed === 1
      ? `Keyframe at frame ${frame} deleted. Ctrl+Z brings it back.`
      : `${removed} keyframes at frame ${frame} deleted.`
  );
}

export function setEasing(value) {
  if (!EASINGS[value]) return;
  const frame = store.state.frame;
  if (store.state.selectedKeyFrame === frame && keysAtFrame(frame).length) {
    history.record(() => setKeyframeEasing(frame, value));
    toast(`${EASINGS[value].label} easing on frame ${frame}.`);
    return;
  }
  store.state.easing = value;
  store.emit('animation:change');
  toast(`New keyframes will use ${EASINGS[value].label.toLowerCase()} easing.`);
}

/* --- modifiers ------------------------------------------------------------ */

export function toggleSmooth() {
  if (!store.state.selection.length) {
    toast('Select a shape first.');
    return;
  }
  const node = scene.findEntry(store.state.selection[0])?.node;
  const next = !node?.smooth;
  const changed = history.record(() => scene.setNodeModifier(store.state.selection, { smooth: next }));
  if (!changed) {
    toast('A group has no surface of its own — select a shape inside it to smooth it.');
    return;
  }
  toast(next ? 'Smooth on — hard edges rounded.' : 'Smooth off.');
}

/** The range every reshape slider offers, in model units. */
export const MODIFIER_RANGES = {
  round: { min: 0, max: 0.8, step: 0.05 },
  bend: { min: -90, max: 90, step: 5 },
  twist: { min: -180, max: 180, step: 15 },
  taper: { min: -80, max: 80, step: 5 },
  stretch: { min: 0, max: 80, step: 5 },
  squash: { min: 0, max: 80, step: 5 },
  wave: { min: -100, max: 100, step: 5 },
};

/** Live modifier value, recorded by the caller's begin()/end() gesture. */
export function applyModifierValue(key, value) {
  const range = MODIFIER_RANGES[key];
  if (!range) return 0;
  const number = Math.max(range.min, Math.min(range.max, Number(value) || 0));
  return scene.setNodeModifier(store.state.selection, { [key]: number });
}

/* --- sculpt --------------------------------------------------------------- */

export function setSculpt(force) {
  const next = typeof force === 'boolean' ? force : !store.state.sculptOn;
  if (store.state.sculptOn === next) return;

  // There has to be one shape with a surface before the brush means anything.
  const node = next ? scene.nodeById(store.state.selection[0]) : null;
  if (next && (store.state.selection.length !== 1 || !node || node.type === 'group')) {
    toast('Select a single shape, then turn on Sculpt mode and drag across it.');
    return;
  }

  // One brush at a time: the two modes share the pointer and the ring.
  if (next && store.state.paintOn) setPaint(false);

  store.state.sculptOn = next;
  store.emit('sculpt:change', { on: next });
  if (next) toast(`Sculpt on — drag across ${node.name}. Shift-drag pulls out, Esc leaves sculpt.`);
}

/** Brush settings are preferences, so they do not enter the undo stack. */
export function setBrushSize(value) {
  const size = Math.max(0.15, Math.min(1.6, Number(value) || 0.55));
  store.state.sculptSize = size;
  return size;
}

export function setBrushStrength(value) {
  const strength = Math.max(0.02, Math.min(0.4, Number(value) || 0.14));
  store.state.sculptStrength = strength;
  return strength;
}

export function resetSculpt() {
  const nodes = store.state.selection
    .map((id) => scene.nodeById(id))
    .filter((node) => node && node.type !== 'group');

  if (!nodes.length) {
    toast('Select a shape with sculpted dents first.');
    return;
  }
  if (!nodes.some((node) => node.dents?.length)) {
    toast('This shape has no dents yet — turn on Sculpt mode and drag across it.');
    return;
  }

  history.record(() => {
    nodes.forEach((node) => {
      node.dents = [];
      node.sculpt = (node.sculpt || 0) + 1;
    });
    scene.sync();
    store.emit('scene:change');
  });
  toast('Sculpt cleared. Ctrl+Z brings the dents back.');
}

/* --- paint ---------------------------------------------------------------- */

export function setPaint(force) {
  const next = typeof force === 'boolean' ? force : !store.state.paintOn;

  // Leaving sculpt first keeps its stroke closed and its dents recorded.
  if (next && store.state.sculptOn) setSculpt(false);
  if (store.state.paintOn === next) return;

  // There has to be one shape with a surface before the brush means anything.
  const node = next ? scene.nodeById(store.state.selection[0]) : null;
  if (next && (store.state.selection.length !== 1 || !node || node.type === 'group')) {
    toast('Select a single shape, then turn on Paint mode and drag across it.');
    return;
  }

  store.state.paintOn = next;
  store.emit('paint:change', { on: next });
  if (next) {
    toast(`Paint on — drag across ${node.name} to colour it. Esc stops painting.`);
  }
}

/** Paint settings are preferences, so they do not enter the undo stack. */
export function setPaintColour(value) {
  const hex = String(value || '').trim();
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return store.state.paintColor;
  store.state.paintColor = hex.toLowerCase();
  store.emit('paint:change', { color: store.state.paintColor });
  return store.state.paintColor;
}

export function setPaintSize(value) {
  const size = Math.max(0.15, Math.min(1.6, Number(value) || 0.3));
  store.state.paintSize = size;
  return size;
}

export function resetPaint() {
  const nodes = store.state.selection
    .map((id) => scene.nodeById(id))
    .filter((node) => node && node.type !== 'group');

  if (!nodes.length) {
    toast('Select a painted shape first.');
    return;
  }
  const painted = nodes.filter((node) => node.splats?.length);
  if (!painted.length) {
    toast('This shape has no paint yet — turn on Paint mode and drag across it.');
    return;
  }

  history.record(() => {
    // Only the shapes that carry paint are touched; bumping the other selected
    // shapes would rebuild meshes that have nothing to clear.
    painted.forEach((node) => {
      node.splats = [];
      node.paint = (node.paint || 0) + 1;
    });
    scene.sync();
    store.emit('scene:change');
  });
  toast('Paint cleared. Ctrl+Z brings it back.');
}

export function mirror() {
  if (!store.state.selection.length) {
    toast('Select a shape to mirror.');
    return;
  }
  const count = history.record(() => scene.mirrorSelection());
  if (!count) {
    toast('Nothing was mirrored.', { tone: 'error' });
    return;
  }
  toast(count === 1 ? 'Mirrored copy added.' : `${count} mirrored copies added.`);
}

export function circularCopies() {
  if (!store.state.selection.length) {
    toast('Select a shape to repeat.');
    return;
  }
  const count = history.record(() => scene.circularCopies(6));
  if (!count) {
    toast('Nothing was added.', { tone: 'error' });
    return;
  }
  toast(`${count} copies arranged in a ring.`);
}

/* --- frames --------------------------------------------------------------- */

export function setFrame(frame) {
  const next = Math.min(store.state.frames, Math.max(1, Math.round(frame)));
  if (next === store.state.frame) return;
  store.state.frame = next;
  store.emit('frame:change', { frame: next });
}

export function stepFrame(delta) {
  setFrame(store.state.frame + delta);
}

/* --- files ---------------------------------------------------------------- */

export function exportPng() {
  try {
    savePng();
    store.flag('png');
    toast('PNG saved to your downloads.');
  } catch (error) {
    toast(error.message || 'Could not save the PNG.', { tone: 'error' });
  }
}

export async function exportGlb() {
  const button = document.querySelector('[data-action="export-glb"]');
  if (button?.disabled) return;
  if (button) button.disabled = true;
  try {
    const result = await saveGlb();
    toast(`GLB saved — ${Math.max(1, Math.round(result.bytes / 1024))} KB.`);
  } catch (error) {
    toast(error.message || 'Could not export the model.', { tone: 'error' });
  } finally {
    if (button) button.disabled = false;
  }
}

export async function exportGif() {
  const button = document.querySelector('[data-action="export-gif"]');
  if (button?.disabled) return;
  if (button) button.disabled = true;
  toast('Rendering your GIF — this takes a few seconds.');
  try {
    const result = await saveGif();
    toast(`GIF saved — ${result.frames} frames at ${result.width}×${result.height}.`);
  } catch (error) {
    toast(error.message || 'Could not export the GIF.', { tone: 'error' });
  } finally {
    if (button) button.disabled = false;
  }
}

export function saveProjectFile() {
  try {
    saveProject();
    toast('Project saved as a JSON file.');
  } catch (error) {
    toast(error.message || 'Could not save the project.', { tone: 'error' });
  }
}

export function openProject() {
  pickProjectFile((file) => {
    loadProjectFile(file)
      .then(() => toast('Project loaded.'))
      .catch((error) => toast(error.message || 'That file could not be read.', { tone: 'error' }));
  });
}

/**
 * Phone layout: the lessons and the assistant live in a drawer instead of a
 * third column, so this is the button on the stage that slides it in.
 */
export function toggleLearn(force) {
  const wasOpen = document.body.dataset.learn === 'on';
  const next = typeof force === 'boolean' ? force : !wasOpen;
  document.body.dataset.learn = next ? 'on' : 'off';
  document.querySelectorAll('.learn-fab').forEach((button) => {
    button.setAttribute('aria-expanded', String(next));
  });
  if (next === wasOpen) return;

  // The closed drawer is off the right edge and out of the tab order, so focus
  // travels with it: in to the close button, and back to the button that opened it.
  const target = next
    ? document.querySelector('.rightpanel .panel-close')
    : document.querySelector('.learn-fab');
  target?.focus();
}

/* --- modes ---------------------------------------------------------------- */

export function setMode(mode) {
  setWorkspaceMode(mode);
  if (mode === 'guided') showPanelTab(0);
}

/* --- dispatcher ----------------------------------------------------------- */

const HANDLERS = {
  'add-shape': (el) => addShape(el.dataset.shape),
  'set-tool': (el) => setTool(el.dataset.tool),
  'set-mode': (el) => setMode(el.dataset.mode),
  duplicate,
  group,
  ungroup,
  delete: removeSelected,
  undo,
  redo,
  'export-png': exportPng,
  'export-gif': exportGif,
  'export-glb': exportGlb,
  'frame-all': frameAll,
  'frame-selection': frameSelection,
  'toggle-look': () => toggleLook(),
  'toggle-light': () => toggleLight(),
  'toggle-mods': () => toggleMods(),
  'toggle-starters': () => toggleStarters(),
  'toggle-library': () => toggleLibrary(),
  'toggle-outliner': () => toggleOutliner(),
  'toggle-learn': () => toggleLearn(),
  'add-keyframe': addKeyframe,
  'delete-keyframe': deleteKeyframe,
  preset: (el) => applyPreset(el.dataset.preset),
  play,
  'save-project': saveProjectFile,
  'open-project': openProject,
  'frame-prev': () => stepFrame(-1),
  'frame-next': () => stepFrame(1),
};

/** One delegated listener for every [data-action] in the app. */
export function bindActions(root = document) {
  root.addEventListener('click', (event) => {
    const el = event.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const handler = HANDLERS[el.dataset.action];
    if (handler) {
      event.preventDefault();
      handler(el, event);
    }
  });
}
