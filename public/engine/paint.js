/**
 * Paint mode: drag colour onto the selected shape.
 *
 * A dab is plain data on the node — a point in the shape's own space, a radius,
 * a colour and an opacity — so a stroke is one undo step, survives a reload,
 * stays put when a modifier reshapes the surface afterwards and comes out of a
 * GLB as per-vertex colours. No colour buffer is stored anywhere.
 */
import { viewport } from './viewport.js';
import { store } from './store.js';
import { basePointFor, findEntry, pickPoint } from './scene.js';
import { beginNode, end } from './history.js';
import { flushFrame, hideBrush, queueFrame, showBrush } from './brush.js';
import { toast } from '../components/toast.js';

/** Enough dabs to cover a whole shape without making every rebuild crawl. */
export const PAINT_LIMIT = 900;

let boundNotified = false;
let painting = false;
let lastPoint = null;

/** The one shape paint mode is allowed to touch, or null. */
function paintTarget() {
  if (!store.state.paintOn || store.state.selection.length !== 1) return null;
  const entry = findEntry(store.state.selection[0]);
  if (!entry || entry.node.type === 'group') return null;
  return entry.node;
}

/** Lay down one dab, unless the last one is still within the brush. */
function addSplat(node, hit) {
  const radius = Number(store.state.paintSize) || 0.3;
  if (lastPoint) {
    const gap = Math.hypot(
      hit.point[0] - lastPoint[0],
      hit.point[1] - lastPoint[1],
      hit.point[2] - lastPoint[2]
    );
    // Tighter than a sculpt stroke: colour wants a continuous wash, not scoops.
    if (gap < radius * 0.12) return;
  }

  if (!Array.isArray(node.splats)) node.splats = [];
  if (node.splats.length >= PAINT_LIMIT) {
    // Say so once per stroke instead of quietly swallowing the rest of the drag.
    if (!boundNotified) {
      boundNotified = true;
      toast(`${node.name} is full at ${PAINT_LIMIT} paint dabs — press Clear paint to start it over.`);
    }
    return;
  }

  // The surface may be bent or dented; the colour belongs in the shape's own
  // space so it stays where it was painted when a slider moves afterwards.
  const spot = basePointFor(node, hit.point);

  node.splats.push({
    p: spot.point.map((value) => Number(value.toFixed(3))),
    r: Number(radius.toFixed(3)),
    c: store.state.paintColor,
    a: 0.9,
  });
  node.paint = (node.paint || 0) + 1;
  lastPoint = hit.point;

  queueFrame();
}

/* --- pointer handling ----------------------------------------------------- */

function hitUnderPointer(event) {
  const node = paintTarget();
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
  boundNotified = false;
  viewport.controls.enabled = false;
  // Only this shape changes, so only its own copy is kept for undo.
  beginNode(found.node);
  addSplat(found.node, found.hit);
}

function onPointerMove(event) {
  // Sculpt owns the ring whenever paint is off, so leave it alone.
  if (!store.state.paintOn) return;

  const node = paintTarget();
  if (!node) {
    hideBrush();
    return;
  }

  const hit = pickPoint(node.id, event.clientX, event.clientY);
  showBrush(node, hit, store.state.paintSize, store.state.paintColor);
  if (!painting || !hit) return;
  addSplat(node, hit);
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
  const on = store.state.paintOn;
  document.body.dataset.paint = on ? 'true' : 'false';
  hideBrush();
  if (!on) {
    painting = false;
    viewport.controls.enabled = true;
    flushFrame();
    end();
  }
}

export function initPaint() {
  window.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp, true);
  viewport.renderer.domElement.addEventListener('pointerleave', hideBrush);

  store.on('paint:change', syncMode);
  store.on('selection:change', hideBrush);

  syncMode();
}
