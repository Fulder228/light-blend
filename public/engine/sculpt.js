/**
 * Sculpt mode: drag across the selected shape to press dents into it.
 *
 * Dents are plain data on the node — a point, a direction, a radius and a
 * strength — so a stroke is one undo step, survives a reload and is baked into
 * the mesh on export. No vertex buffer is stored anywhere.
 */
import { viewport } from './viewport.js';
import { store } from './store.js';
import { basePointFor, findEntry, pickPoint } from './scene.js';
import { beginNode, end } from './history.js';
import { flushFrame, hideBrush, queueFrame, showBrush } from './brush.js';
import { toast } from '../components/toast.js';

/** Enough strokes for a whole surface without making every rebuild crawl. */
export const DENT_LIMIT = 600;

/** The sculpt ring stays the app's accent lime; paint shows its own colour. */
const BRUSH_COLOR = '#d8ff3e';

let capNotified = false;
let painting = false;
let lastPoint = null;

/** The one shape sculpt mode is allowed to touch, or null. */
function sculptTarget() {
  if (!store.state.sculptOn || store.state.selection.length !== 1) return null;
  const entry = findEntry(store.state.selection[0]);
  if (!entry || entry.node.type === 'group') return null;
  return entry.node;
}

/** Press one dent in, unless the last one is still within the brush. */
function addDent(node, hit, pullOut) {
  const radius = store.state.sculptSize;
  if (lastPoint) {
    const gap = Math.hypot(
      hit.point[0] - lastPoint[0],
      hit.point[1] - lastPoint[1],
      hit.point[2] - lastPoint[2]
    );
    if (gap < radius * 0.35) return;
  }

  if (!Array.isArray(node.dents)) node.dents = [];
  if (node.dents.length >= DENT_LIMIT) {
    // Say so once per stroke instead of quietly swallowing the rest of the drag.
    if (!capNotified) {
      capNotified = true;
      toast(`${node.name} is full at ${DENT_LIMIT} dents — press Reset sculpt to start it over.`);
    }
    return;
  }

  // The hit is on the reshaped surface; the dent belongs in the shape's own
  // space so it stays put when Bend or Taper changes later.
  const spot = basePointFor(node, hit.point);
  const strength = store.state.sculptStrength * (pullOut ? 1 : -1);

  // Push rather than replace: the same array is the key the dent grid is cached
  // under, so appending keeps the stroke from rebuilding that grid every frame.
  node.dents.push({
    p: spot.point.map((value) => Number(value.toFixed(3))),
    n: spot.normal.map((value) => Number(value.toFixed(3))),
    r: Number(radius.toFixed(3)),
    s: Number(strength.toFixed(3)),
  });
  node.sculpt = (node.sculpt || 0) + 1;
  lastPoint = hit.point;

  queueFrame();
}

/* --- pointer handling ----------------------------------------------------- */

function hitUnderPointer(event) {
  const node = sculptTarget();
  if (!node) return null;
  const hit = pickPoint(node.id, event.clientX, event.clientY);
  return hit ? { node, hit } : null;
}

function onPointerDown(event) {
  if (event.button !== 0 || event.target !== viewport.renderer.domElement) return;
  const found = hitUnderPointer(event);
  if (!found) return;

  // Capture phase, so the camera orbit controller never sees this drag.
  painting = true;
  lastPoint = null;
  capNotified = false;
  viewport.controls.enabled = false;
  // Only this shape changes, so only its own copy is kept for undo.
  beginNode(found.node);
  addDent(found.node, found.hit, event.shiftKey);
}

function onPointerMove(event) {
  // Paint owns the ring whenever sculpt is off, so leave it alone.
  if (!store.state.sculptOn) return;

  const node = sculptTarget();
  if (!node) {
    hideBrush();
    return;
  }

  const hit = pickPoint(node.id, event.clientX, event.clientY);
  showBrush(node, hit, store.state.sculptSize, BRUSH_COLOR);
  if (!painting || !hit) return;
  addDent(node, hit, event.shiftKey);
}

function onPointerUp() {
  if (!painting) return;
  painting = false;
  lastPoint = null;
  viewport.controls.enabled = true;
  flushFrame();
  end();
}

function syncMode() {
  const on = store.state.sculptOn;
  document.body.dataset.sculpt = on ? 'true' : 'false';
  hideBrush();
  if (!on) {
    painting = false;
    viewport.controls.enabled = true;
    flushFrame();
    end();
  }
}

export function initSculpt() {
  window.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp, true);
  viewport.renderer.domElement.addEventListener('pointerleave', hideBrush);

  store.on('sculpt:change', syncMode);
  store.on('selection:change', hideBrush);

  syncMode();
}
