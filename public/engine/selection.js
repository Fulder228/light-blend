/**
 * Selection + gizmo.
 *
 * One transform gizmo at a time (Move / Rotate / Scale). With several shapes
 * selected the gizmo drives a proxy at the group centre and the delta is
 * applied to every selected shape.
 */
import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { viewport } from './viewport.js';
import { store } from './store.js';
import { sync, object3d, findEntry, setSelection, raycast, getRoot } from './scene.js';
import { begin, end } from './history.js';

let transform = null;
let boxHelper = null;
const selectionBounds = new THREE.Box3();
let proxy = null;
let dragStarts = [];
const invProxyStart = new THREE.Matrix4();
const tempMatrix = new THREE.Matrix4();
const tempPos = new THREE.Vector3();
const tempQuat = new THREE.Quaternion();
const tempScale = new THREE.Vector3();
let draggingGizmo = false;
let downPoint = null;

/** UI tool names -> TransformControls modes. */
const MODES = { move: 'translate', rotate: 'rotate', scale: 'scale' };

/** Drag steps while Grid snap is on: half a floor square, 15 degrees, a tenth. */
const SNAP = { translate: 0.5, rotate: Math.PI / 12, scale: 0.1 };

function applyToolMode() {
  transform.setMode(MODES[store.state.tool] || 'translate');
}

function applySnap() {
  const on = store.state.snap;
  transform.setTranslationSnap(on ? SNAP.translate : null);
  transform.setRotationSnap(on ? SNAP.rotate : null);
  transform.setScaleSnap(on ? SNAP.scale : null);
}

export function initSelection() {
  const { scene, camera, renderer } = viewport;

  // lime bounding slice around the selection
  boxHelper = new THREE.Box3Helper(selectionBounds, new THREE.Color(0xd8ff3e));
  boxHelper.material.depthTest = false;
  boxHelper.material.transparent = true;
  boxHelper.material.opacity = 0.85;
  boxHelper.renderOrder = 999;
  boxHelper.visible = false;
  scene.add(boxHelper);

  transform = new TransformControls(camera, renderer.domElement);
  transform.setSize(0.92);
  transform.setSpace('world');
  scene.add(transform);
  applyToolMode();
  applySnap();
  transform.visible = false;

  transform.addEventListener('dragging-changed', (event) => {
    draggingGizmo = event.value;
    viewport.controls.enabled = !event.value;
    if (event.value) {
      begin();
      captureStarts();
      store.emit('edit:begin');
    } else {
      resyncAfterDrag();
    }
  });

  transform.addEventListener('objectChange', () => {
    if (!transform.object) return;
    if (transform.object === proxy) applyProxyDelta();
    else writeBack(transform.object);
    store.state.hasMoved = true;
    updateBounds();
  });

  window.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('pointerup', onPointerUp, true);

  store.on('selection:change', () => refresh());
  store.on('scene:change', () => refresh());
  store.on('tool:change', () => {
    applyToolMode();
  });
  store.on('snap:change', applySnap);
  store.on('sculpt:change', refresh);

  refresh();
}

/* --- pointer picking ------------------------------------------------------ */

function onPointerDown(event) {
  if (event.button !== 0) {
    downPoint = null;
    return;
  }
  downPoint = { x: event.clientX, y: event.clientY, target: event.target };
}

function onPointerUp(event) {
  if (!downPoint || event.button !== 0) {
    downPoint = null;
    return;
  }
  const moved = Math.hypot(event.clientX - downPoint.x, event.clientY - downPoint.y);
  const onCanvas = downPoint.target === viewport.renderer.domElement;
  const hitGizmo = draggingGizmo || !!transform.axis;
  downPoint = null;

  // a real camera drag counts as "looked around" for the lesson checks
  if (onCanvas && moved > 12) store.flag('orbited');

  if (!onCanvas || moved > 5 || hitGizmo) return;

  const id = raycast(event.clientX, event.clientY);
  if (!id) {
    if (!event.shiftKey) setSelection([]);
    return;
  }
  if (event.shiftKey) {
    const current = store.state.selection;
    setSelection(current.includes(id) ? current.filter((x) => x !== id) : [...current, id]);
  } else {
    setSelection([id]);
  }
}

/* --- gizmo state ---------------------------------------------------------- */

function updateBounds() {
  selectionBounds.makeEmpty();
  store.state.selection.forEach((id) => {
    const obj = object3d(id);
    if (obj) selectionBounds.expandByObject(obj);
  });
  if (!selectionBounds.isEmpty()) selectionBounds.expandByScalar(0.04);
  boxHelper.visible = !selectionBounds.isEmpty();
}

function ensureProxy() {
  if (!proxy) {
    proxy = new THREE.Object3D();
    proxy.name = 'lb-pivot';
    viewport.scene.add(proxy);
  }
  return proxy;
}

function refresh() {
  const ids = store.state.selection;
  updateBounds();

  // Sculpt mode shows the brush on the surface instead of a gizmo to drag.
  if (store.state.sculptOn) {
    transform.detach();
    transform.visible = false;
    return;
  }

  if (!ids.length) {
    transform.detach();
    transform.visible = false;
    return;
  }

  if (ids.length === 1) {
    const obj = object3d(ids[0]);
    if (obj) {
      transform.attach(obj);
      transform.visible = true;
      return;
    }
  }

  const pivot = ensureProxy();
  const center = selectionBounds.isEmpty()
    ? new THREE.Vector3(0, 0.6, 0)
    : selectionBounds.getCenter(new THREE.Vector3());
  pivot.position.copy(center);
  pivot.rotation.set(0, 0, 0);
  pivot.scale.set(1, 1, 1);
  pivot.updateMatrixWorld(true);
  transform.attach(pivot);
  transform.visible = true;
}

/* --- writing transforms back into the model ------------------------------ */

function writeBack(obj) {
  const id = obj.userData.nodeId;
  if (!id) return;
  const entry = findEntry(id);
  if (!entry) return;
  entry.node.position = [obj.position.x, obj.position.y, obj.position.z];
  entry.node.rotation = [obj.rotation.x, obj.rotation.y, obj.rotation.z];
  entry.node.scale = [obj.scale.x, obj.scale.y, obj.scale.z];
}

function captureStarts() {
  dragStarts = [];
  if (transform.object !== proxy) return;
  invProxyStart.copy(proxy.matrixWorld).invert();
  store.state.selection.forEach((id) => {
    const obj = object3d(id);
    if (!obj) return;
    // only shapes that sit directly at the scene root move as a group
    if (obj.parent !== getRoot()) return;
    dragStarts.push({ id, obj, world: obj.matrixWorld.clone() });
  });
}

function applyProxyDelta() {
  tempMatrix.multiplyMatrices(proxy.matrixWorld, invProxyStart);
  dragStarts.forEach((start) => {
    const target = new THREE.Matrix4().multiplyMatrices(tempMatrix, start.world);
    target.decompose(tempPos, tempQuat, tempScale);
    start.obj.position.copy(tempPos);
    start.obj.quaternion.copy(tempQuat);
    start.obj.scale.copy(tempScale);
    writeBack(start.obj);
  });
}

function resyncAfterDrag() {
  sync();
  end();
  updateBounds();
  store.emit('scene:change');
}
