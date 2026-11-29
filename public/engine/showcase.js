/**
 * Landing page hero scene: three primitives, one light rig, slow rotation.
 * Independent of the editor viewport so the landing page stays light.
 */
import * as THREE from 'three';

const GRID = {
  dark: { line: 0x2b313a, major: 0x3a424e },
  light: { line: 0xd9d3c5, major: 0xbdb6a5 },
};

export function initShowcase(canvas) {
  if (!canvas) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    canvas.remove();
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
  camera.position.set(4.2, 3.1, 5.6);
  camera.lookAt(0, 0.85, 0);

  const stage = new THREE.Group();
  scene.add(stage);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.76, 0.25, 28, 72),
    new THREE.MeshStandardMaterial({ color: 0xd8ff3e, metalness: 0.28, roughness: 0.34 })
  );
  ring.position.set(-0.1, 1.55, -0.1);
  ring.rotation.set(1.05, 0.2, 0.5);
  ring.castShadow = true;
  stage.add(ring);

  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xf0ece2, metalness: 0.06, roughness: 0.55 })
  );
  cube.position.set(1.35, 0.5, -0.5);
  cube.rotation.y = 0.62;
  cube.castShadow = true;
  stage.add(cube);

  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.44, 40, 28),
    new THREE.MeshStandardMaterial({ color: 0x9aa5b2, metalness: 0.9, roughness: 0.16 })
  );
  ball.position.set(-1.32, 0.44, 0.74);
  ball.castShadow = true;
  stage.add(ball);

  scene.add(new THREE.HemisphereLight(0xdfe8f2, 0x181c22, 0.7));

  const key = new THREE.DirectionalLight(0xfff6e6, 2.4);
  key.position.set(4, 7, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -6;
  key.shadow.camera.right = 6;
  key.shadow.camera.top = 6;
  key.shadow.camera.bottom = -6;
  key.shadow.bias = -0.001;
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xbcd2ea, 0.6);
  fill.position.set(-5, 3, -4);
  scene.add(fill);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 30),
    new THREE.ShadowMaterial({ opacity: 0.2, transparent: true })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  let grid = null;
  const buildGrid = (theme) => {
    const colors = GRID[theme] || GRID.dark;
    if (grid) {
      scene.remove(grid);
      grid.geometry.dispose();
      grid.material.dispose();
    }
    grid = new THREE.GridHelper(12, 12, colors.major, colors.line);
    grid.material.transparent = true;
    grid.material.opacity = 0.62;
    grid.position.y = 0.002;
    scene.add(grid);
  };

  const applyTheme = (theme) => {
    buildGrid(theme);
    floor.material.opacity = theme === 'light' ? 0.13 : 0.22;
  };

  applyTheme(document.documentElement.dataset.theme || 'dark');
  window.addEventListener('lb:theme', (event) => applyTheme(event.detail.theme));

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  let visible = true;
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  }).observe(canvas);

  // The hero drifts on its own, so it is the one motion the reduced-motion
  // setting has to switch off. The scene still renders, just still.
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const clock = new THREE.Clock();
  const loop = () => {
    const delta = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;
    if (visible) {
      if (!reduceMotion.matches) {
        stage.rotation.y += delta * 0.26;
        cube.rotation.y += delta * 0.1;
        ball.position.y = 0.44 + Math.sin(elapsed * 1.6) * 0.07;
        ring.rotation.z = 0.5 + Math.sin(elapsed * 0.9) * 0.16;
      }
      renderer.render(scene, camera);
    }
    requestAnimationFrame(loop);
  };
  loop();
}
