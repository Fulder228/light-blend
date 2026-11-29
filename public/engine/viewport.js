/**
 * Viewport: renderer, camera, lights, grid and the render loop.
 *
 * The camera uses a view offset so the scene sits in the gap between the
 * left rail and the right panel, even though the canvas is full-bleed.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const viewport = {
  renderer: null,
  scene: null,
  camera: null,
  controls: null,
  grid: null,
  ready: false,
};

let host = null;
let keyLight = null;
let fillLight = null;
let shadowCatcher = null;
let onFrame = null;
let currentTheme = 'dark';
let currentLighting = { key: 2.3, fill: 0.55, softness: 0.35 };

const THEME_COLORS = {
  dark: { line: 0x2b313a, major: 0x3a424e },
  light: { line: 0xd9d3c5, major: 0xbdb6a5 },
};

function buildGrid(theme) {
  const colors = THEME_COLORS[theme] || THEME_COLORS.dark;
  if (viewport.grid) {
    viewport.scene.remove(viewport.grid);
    viewport.grid.geometry.dispose();
    viewport.grid.material.dispose();
  }
  const grid = new THREE.GridHelper(24, 24, colors.major, colors.line);
  grid.material.transparent = true;
  grid.material.opacity = 0.75;
  grid.position.y = 0.001;
  viewport.grid = grid;
  viewport.scene.add(grid);
}

export function initViewport(container) {
  host = container;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (error) {
    return { ok: false, error };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  host.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0e1013, 26, 46);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  camera.position.set(4.4, 3.6, 5.8);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.minDistance = 1.6;
  controls.maxDistance = 34;
  controls.maxPolarAngle = Math.PI / 2 - 0.03;
  controls.target.set(0, 0.62, 0);
  controls.update();

  /* --- light rig: one key with shadows, one soft fill, one sky bounce ---- */
  const hemi = new THREE.HemisphereLight(0xdfe8f2, 0x1b2026, 0.55);
  scene.add(hemi);

  keyLight = new THREE.DirectionalLight(0xfff6e6, 2.3);
  keyLight.position.set(5.2, 8.4, 4.6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 26;
  keyLight.shadow.camera.left = -9;
  keyLight.shadow.camera.right = 9;
  keyLight.shadow.camera.top = 9;
  keyLight.shadow.camera.bottom = -9;
  keyLight.shadow.bias = -0.0008;
  keyLight.shadow.radius = 3;
  scene.add(keyLight);

  fillLight = new THREE.DirectionalLight(0xbcd2ea, 0.55);
  fillLight.position.set(-6, 3.4, -5.2);
  scene.add(fillLight);

  /* invisible floor that only catches shadows */
  shadowCatcher = new THREE.Mesh(
    new THREE.PlaneGeometry(48, 48),
    new THREE.ShadowMaterial({ opacity: 0.22, transparent: true })
  );
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.receiveShadow = true;
  scene.add(shadowCatcher);

  viewport.renderer = renderer;
  viewport.scene = scene;
  viewport.camera = camera;
  viewport.controls = controls;
  viewport.ready = true;

  buildGrid(document.documentElement.dataset.theme || 'dark');

  const resizeObserver = new ResizeObserver(() => resize());
  resizeObserver.observe(host);
  resize();

  renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());

  const loop = () => {
    controls.update();
    renderer.render(scene, camera);
    if (onFrame) onFrame();
    requestAnimationFrame(loop);
  };
  loop();

  return { ok: true };
}

/** Full-bleed canvas, but the projection is nudged into the visible gap. */
export function resize() {
  if (!viewport.ready || !host) return;
  const width = host.clientWidth;
  const height = host.clientHeight;
  if (!width || !height) return;

  viewport.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  viewport.renderer.setSize(width, height, false);

  const camera = viewport.camera;
  camera.aspect = width / height;

  const rail = document.querySelector('.rail');
  const panel = document.querySelector('.rightpanel');
  const railW = rail ? rail.getBoundingClientRect().width : 0;
  const panelW = panel ? panel.getBoundingClientRect().width : 0;
  const shift = Math.round((panelW - railW) / 2);
  if (shift !== 0) camera.setViewOffset(width, height, shift, 0, width, height);
  else camera.clearViewOffset();

  camera.updateProjectionMatrix();
}

export function applyViewportTheme(theme) {
  if (!viewport.ready) return;
  currentTheme = theme;
  buildGrid(theme);
  viewport.renderer.toneMappingExposure = theme === 'light' ? 1.0 : 1.05;
  const bg = theme === 'light' ? 0xe7e2d6 : 0x0e1013;
  viewport.scene.fog.color.set(bg);
  keyLight.color.set(theme === 'light' ? 0xffffff : 0xfff6e6);
  applyLighting();
}

/** Apply the scene light rig. Softness controls how dark the contact shadow is. */
export function applyLighting(next) {
  if (next) currentLighting = { ...currentLighting, ...next };
  if (!viewport.ready) return;
  keyLight.intensity = currentLighting.key;
  fillLight.intensity = currentLighting.fill;
  const darkness = 0.06 + 0.34 * (1 - currentLighting.softness);
  shadowCatcher.material.opacity = darkness * (currentTheme === 'light' ? 0.62 : 1);
}

export function setFrameCallback(fn) {
  onFrame = fn;
}

/** Frame a bounding box (or everything) with a little air around it. */
export function frameBox(box) {
  if (!viewport.ready) return;
  const camera = viewport.camera;
  const controls = viewport.controls;

  if (!box || box.isEmpty()) {
    controls.target.set(0, 0.62, 0);
    camera.position.set(4.4, 3.6, 5.8);
    controls.update();
    return;
  }

  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, 0.9);
  const distance = (radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.45;
  const direction = camera.position.clone().sub(controls.target).normalize();

  controls.target.copy(sphere.center);
  camera.position.copy(sphere.center).addScaledVector(direction, Math.max(distance, 2.4));
  controls.update();
}
