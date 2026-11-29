/**
 * The brush both surface modes share.
 *
 * Sculpt and paint differ in what they write into the shape, not in how they
 * behave: a lime ring follows the surface under the pointer, and a drag rebuilds
 * at most once per frame. Keeping that here means the two modes cannot drift
 * apart, and only one ring ever exists in the scene.
 */
import * as THREE from 'three';
import { viewport } from './viewport.js';
import { store } from './store.js';
import { object3d, sync } from './scene.js';

let ring = null;
let queuedFrame = 0;

const tempPoint = new THREE.Vector3();
const tempNormal = new THREE.Vector3();
const tempScale = new THREE.Vector3();
const normalMatrix = new THREE.Matrix3();
const FORWARD = new THREE.Vector3(0, 0, 1);

function ringMesh() {
  if (ring) return ring;
  ring = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1, 48),
    new THREE.MeshBasicMaterial({
      color: 0xd8ff3e,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
      side: THREE.DoubleSide,
    })
  );
  ring.name = 'lb-brush';
  ring.renderOrder = 1000;
  ring.visible = false;
  viewport.scene.add(ring);
  return ring;
}

/** Put the ring on the surface point `hit`, sized in the shape's own units. */
export function showBrush(node, hit, size, color) {
  const brush = ringMesh();
  const obj = object3d(node.id);
  if (!obj || !hit) {
    brush.visible = false;
    return;
  }

  tempPoint.fromArray(hit.point);
  obj.localToWorld(tempPoint);
  normalMatrix.getNormalMatrix(obj.matrixWorld);
  tempNormal.fromArray(hit.normal).applyMatrix3(normalMatrix).normalize();
  obj.getWorldScale(tempScale);
  const average = (tempScale.x + tempScale.y + tempScale.z) / 3;

  brush.material.color.set(color);
  brush.position.copy(tempPoint);
  brush.quaternion.setFromUnitVectors(FORWARD, tempNormal);
  brush.scale.setScalar(Math.max(0.05, size * average));
  brush.visible = true;
}

export function hideBrush() {
  if (ring) ring.visible = false;
}

/**
 * Rebuild at most once per frame. A fast drag fires far more pointer moves than
 * the screen has frames, and each rebuild costs real vertex work — queuing keeps
 * the stroke at frame rate instead of piling work up behind the pointer.
 */
export function queueFrame() {
  if (queuedFrame) return;
  queuedFrame = requestAnimationFrame(() => {
    queuedFrame = 0;
    sync();
    store.emit('scene:change');
  });
}

/** Draw the queued rebuild now, e.g. before a stroke is closed for undo. */
export function flushFrame() {
  if (!queuedFrame) return;
  cancelAnimationFrame(queuedFrame);
  queuedFrame = 0;
  sync();
  store.emit('scene:change');
}
