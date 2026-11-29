/** Export helpers: PNG stills and binary GLB models. */
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { viewport } from './viewport.js';
import { getRoot } from './scene.js';

function download(url, filename) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function cssVar(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

/**
 * Renders the viewport at double resolution, composites it onto the stage
 * gradient (so the file is not transparent) and downloads it as PNG.
 */
export function savePng(filename = 'light-blend.png') {
  const { renderer, scene, camera } = viewport;
  if (!renderer) throw new Error('The viewport is still warming up. Try again in a second.');

  const size = renderer.getSize(new THREE.Vector2());
  const width = size.x;
  const height = size.y;
  if (!width || !height) throw new Error('The viewport has no size yet.');

  const currentRatio = renderer.getPixelRatio();

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * 2);
  renderer.setSize(width, height, false);
  renderer.render(scene, camera);

  const frame = document.createElement('canvas');
  frame.width = renderer.domElement.width;
  frame.height = renderer.domElement.height;
  const ctx = frame.getContext('2d');

  const gradient = ctx.createLinearGradient(0, 0, frame.width, frame.height);
  gradient.addColorStop(0, cssVar('--stage-a', '#151a20'));
  gradient.addColorStop(1, cssVar('--stage-b', '#0a0d10'));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, frame.width, frame.height);
  ctx.drawImage(renderer.domElement, 0, 0);

  const url = frame.toDataURL('image/png');

  renderer.setPixelRatio(currentRatio);
  renderer.setSize(width, height, false);
  renderer.render(scene, camera);

  download(url, filename);
}

/**
 * Export every visible object as a binary glTF (.glb), which opens in any
 * 3D tool. Keyframes are not written — the exported model is the pose you see,
 * bend and twist included, because those are baked into the mesh vertices.
 */
export async function saveGlb(filename = 'light-blend.glb') {
  const root = getRoot();
  if (!root) throw new Error('The scene is still warming up. Try again in a second.');
  if (!root.children.length) throw new Error('Add a shape before exporting a model.');

  // onlyVisible drops hidden objects: an all-hidden scene would write an empty
  // file and look like a broken export.
  const visibleMeshes = (object) =>
    object.visible === false
      ? 0
      : (object.isMesh ? 1 : 0) +
        object.children.reduce((total, child) => total + visibleMeshes(child), 0);
  if (!visibleMeshes(root)) throw new Error('Every object is hidden — show one before exporting.');

  const exporter = new GLTFExporter();
  const result = await exporter.parseAsync(root, { binary: true, onlyVisible: true });
  const blob = new Blob([result], { type: 'model/gltf-binary' });
  const url = URL.createObjectURL(blob);
  download(url, filename);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { bytes: blob.size };
}
