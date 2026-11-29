/**
 * Starter scenes: small hand-built scenes a beginner can open in one click.
 *
 * Each starter is plain model data (the same nodes a student would create), so
 * loading one is just a scene swap — undoable, saveable and exportable like
 * anything else.
 */
import { store, DEFAULT_LIGHTING } from './store.js';
import { makeNode, sync, sceneBox } from './scene.js';
import { frameBox } from './viewport.js';

function shape(type, { name, position, rotation, scale, color, roughness, round } = {}) {
  const node = makeNode(type);
  if (name) node.name = name;
  if (position) node.position = [...position];
  if (rotation) node.rotation = [...rotation];
  if (scale) node.scale = [...scale];
  if (color) node.color = color;
  if (Number.isFinite(roughness)) node.roughness = roughness;
  if (Number.isFinite(round)) node.round = round;
  return node;
}

function character() {
  const body = '#8fdcc4';
  return [
    shape('cylinder', { name: 'Body', position: [0, 0.65, 0], color: body, roughness: 0.5 }),
    shape('cylinder', {
      name: 'Arm left',
      position: [-0.78, 0.92, 0],
      rotation: [0, 0, 0.92],
      scale: [0.35, 0.52, 0.35],
      color: body,
      roughness: 0.5,
    }),
    shape('cylinder', {
      name: 'Arm right',
      position: [0.78, 0.92, 0],
      rotation: [0, 0, -0.92],
      scale: [0.35, 0.52, 0.35],
      color: body,
      roughness: 0.5,
    }),
    shape('ball', { name: 'Head', position: [0, 1.86, 0], color: '#f0a48c', roughness: 0.42 }),
    shape('ball', {
      name: 'Eye left',
      position: [-0.24, 1.98, 0.64],
      scale: [0.2, 0.2, 0.2],
      color: '#14171b',
      roughness: 0.2,
    }),
    shape('ball', {
      name: 'Eye right',
      position: [0.24, 1.98, 0.64],
      scale: [0.2, 0.2, 0.2],
      color: '#14171b',
      roughness: 0.2,
    }),
    shape('cone', { name: 'Hat', position: [0, 2.78, 0], color: '#b9a5f2', roughness: 0.4 }),
  ];
}

function ring() {
  const nodes = [shape('cube', { name: 'Centre', position: [0, 0.6, 0], color: '#e6cf9a', round: 0.3 })];
  const count = 6;
  const radius = 2.6;
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2;
    nodes.push(
      shape('cone', {
        name: `Cone ${index + 1}`,
        position: [Math.cos(angle) * radius, 0.7, Math.sin(angle) * radius],
        rotation: [0, angle, 0],
        color: '#b9a5f2',
      })
    );
  }
  return nodes;
}

function bounce() {
  const ground = shape('plane', { name: 'Ground', position: [0, 0.03, 0], color: '#4a535e' });
  const ball = shape('ball', {
    name: 'Bouncer',
    position: [0, 0.72, 0],
    color: '#f0a48c',
    roughness: 0.35,
  });
  ball.keys = [
    { frame: 1, position: [0, 0.72, 0], rotation: [0, 0, 0], scale: [1, 1, 1], easing: 'spring' },
    { frame: 40, position: [0, 2.7, 0], rotation: [0, 0, 0], scale: [1, 1, 1], easing: 'bounce' },
    { frame: 80, position: [0, 0.72, 0], rotation: [0, 0, 0], scale: [1, 1, 1], easing: 'spring' },
  ];
  return [ground, ball];
}

function stillLife() {
  return [
    shape('plane', { name: 'Table', position: [0, 0.03, 0], color: '#4a535e' }),
    shape('cube', { name: 'Block', position: [-1.25, 0.6, 0], color: '#e6cf9a', round: 0.2 }),
    shape('ball', { name: 'Sphere', position: [0.2, 0.72, 0.1], color: '#8fdcc4' }),
    shape('ring', {
      name: 'Hoop',
      position: [1.45, 0.24, 0.2],
      rotation: [-Math.PI / 2, 0, 0],
      color: '#f0a48c',
    }),
    shape('cylinder', {
      name: 'Column',
      position: [0.9, 0.65, -1.1],
      scale: [0.7, 0.55, 0.7],
      color: '#b9a5f2',
    }),
  ];
}

export const STARTERS = [
  {
    id: 'character',
    name: 'Character',
    blurb: 'A body, head, eyes and a hat from four shape types.',
    icon: 'group',
    build: character,
    lighting: { key: 2.6, fill: 0.6, softness: 0.4 },
  },
  {
    id: 'ring',
    name: 'Ring of cones',
    blurb: 'Six cones circled around a rounded cube.',
    icon: 'circle',
    build: ring,
  },
  {
    id: 'bounce',
    name: 'Bouncing ball',
    blurb: 'Three keyframes with spring and bounce easing — just press play.',
    icon: 'play',
    build: bounce,
    lighting: { key: 2.9, fill: 0.42, softness: 0.5 },
  },
  {
    id: 'still-life',
    name: 'Still life',
    blurb: 'A calm arrangement to light, colour and photograph.',
    icon: 'cube',
    build: stillLife,
  },
];

/** Replace the scene with a starter, framing it. Returns the starter or null. */
export function applyStarter(id) {
  const starter = STARTERS.find((item) => item.id === id);
  if (!starter) return null;

  store.state.objects = starter.build();
  store.state.selection = [];
  store.state.frame = 1;
  store.state.selectedKeyFrame = null;

  // A starter owns the whole stage, light included. Without this, a scene
  // without its own rig would inherit the light of whatever came before it.
  store.state.lighting = { ...DEFAULT_LIGHTING, ...(starter.lighting || {}) };
  store.emit('lighting:change');

  sync();
  store.emit('scene:change');
  store.emit('selection:change', { selection: [] });
  frameBox(sceneBox());
  return starter;
}
