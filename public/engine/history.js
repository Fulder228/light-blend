/**
 * Snapshot undo stack.
 *
 * Most steps store the whole serialised object tree. A sculpt stroke knows it
 * only touches one shape, so it stores that shape's own JSON instead — a brush
 * stroke costs a fraction of the memory and skips stringifying the scene.
 *
 * Drags, sliders and strokes call begin()/beginNode() and end() so a whole
 * gesture becomes one undo step.
 */
import { store } from './store.js';
import { sync, findEntry } from './scene.js';

const past = [];
const future = [];
const LIMIT = 80;
let open = null;

function snapshot() {
  return JSON.stringify({
    objects: store.state.objects,
    selection: store.state.selection,
    lighting: store.state.lighting,
  });
}

function emitState() {
  store.emit('history:change', { canUndo: past.length > 0, canRedo: future.length > 0 });
}

function push(entry) {
  const last = past[past.length - 1];
  if (entry.kind === 'scene' && last?.kind === 'scene' && last.json === entry.json) return;
  past.push(entry);
  if (past.length > LIMIT) past.shift();
  future.length = 0;
  emitState();
}

/** Run a discrete change and remember it as one undo step. */
export function record(fn) {
  const before = snapshot();
  const result = fn();
  if (snapshot() !== before) push({ kind: 'scene', json: before });
  return result;
}

export function begin() {
  if (open === null) open = { kind: 'scene', json: snapshot() };
}

/** Start a gesture that only edits one shape: its own JSON, not the whole scene. */
export function beginNode(node) {
  if (open !== null || !node) return;
  open = { kind: 'node', id: node.id, node, before: JSON.stringify(node) };
}

export function end() {
  if (open === null) return;
  const gesture = open;
  open = null;

  if (gesture.kind === 'node') {
    const after = JSON.stringify(gesture.node);
    if (after !== gesture.before) {
      push({ kind: 'node', id: gesture.id, before: gesture.before, after });
    }
    return;
  }

  if (snapshot() !== gesture.json) push(gesture);
}

function restoreScene(json) {
  const data = JSON.parse(json);
  store.state.objects = data.objects;
  store.state.selection = data.selection.filter((id) => !!findEntry(id));
  if (data.lighting) {
    store.state.lighting = { ...data.lighting };
    store.emit('lighting:change');
  }
  sync();
  store.emit('scene:change');
  store.emit('selection:change', { selection: store.state.selection });
}

/** Put one shape's stored JSON back, leaving the rest of the scene alone. */
function applyNode(entry, json) {
  const node = findEntry(entry.id)?.node;
  if (!node) return;
  const data = JSON.parse(json);
  // A key the shape did not have before (its first dents, say) has to go, and
  // copying over the top alone would leave the new one sitting there.
  Object.keys(node).forEach((key) => {
    if (!(key in data)) delete node[key];
  });
  Object.assign(node, data);
  sync();
  store.emit('scene:change');
}

export function undo() {
  if (!past.length) return false;
  end();
  if (!past.length) return false;

  const entry = past.pop();
  if (entry.kind === 'node') {
    applyNode(entry, entry.before);
    future.push(entry);
  } else {
    future.push({ kind: 'scene', json: snapshot() });
    restoreScene(entry.json);
  }
  emitState();
  return true;
}

export function redo() {
  if (!future.length) return false;
  end();
  if (!future.length) return false;

  const entry = future.pop();
  if (entry.kind === 'node') {
    applyNode(entry, entry.after);
    past.push(entry);
  } else {
    past.push({ kind: 'scene', json: snapshot() });
    restoreScene(entry.json);
  }
  emitState();
  return true;
}

export function reset() {
  past.length = 0;
  future.length = 0;
  open = null;
  emitState();
}

export function canUndo() {
  return past.length > 0;
}

export function canRedo() {
  return future.length > 0;
}
