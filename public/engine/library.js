/**
 * Ready-made objects: small assemblies of the primitives, written as plain
 * part data so the same list feeds the Add object panel and the scene builder.
 *
 * Each part is { type, name, position, rotation, scale, color, roughness } and
 * is placed relative to the object's own base, which sits on the floor.
 */

const SKIN = '#f0a48c';
const BARK = '#8a6a4a';
const LEAF = '#5fbf8f';
const LEAF_DARK = '#46a173';

function tree() {
  return [
    { type: 'cylinder', name: 'Trunk', position: [0, 0.45, 0], scale: [0.4, 0.7, 0.4], color: BARK, roughness: 0.85 },
    {
      type: 'cone',
      name: 'Foliage low',
      position: [0, 1.35, 0],
      scale: [1.05, 1.1, 1.05],
      color: LEAF,
      roughness: 0.75,
      smooth: true,
    },
    {
      type: 'cone',
      name: 'Foliage mid',
      position: [0, 2, 0],
      scale: [0.8, 0.85, 0.8],
      color: LEAF_DARK,
      roughness: 0.75,
      smooth: true,
    },
    {
      type: 'cone',
      name: 'Foliage top',
      position: [0, 2.5, 0],
      scale: [0.55, 0.6, 0.55],
      color: LEAF,
      roughness: 0.75,
      smooth: true,
    },
  ];
}

function house() {
  return [
    { type: 'cube', name: 'Walls', position: [0, 0.66, 0], scale: [1.6, 1.1, 1.3], color: '#e8e2d4', roughness: 0.8 },
    {
      type: 'pyramid',
      name: 'Roof',
      position: [0, 1.94, 0],
      scale: [1.65, 0.9, 1.4],
      color: '#c98a6a',
      roughness: 0.65,
    },
    { type: 'cube', name: 'Door', position: [0, 0.36, 0.79], scale: [0.3, 0.6, 0.08], color: '#6b4a32' },
    { type: 'cube', name: 'Window left', position: [-0.55, 0.86, 0.79], scale: [0.24, 0.24, 0.06], color: '#9fd4ea' },
    { type: 'cube', name: 'Window right', position: [0.55, 0.86, 0.79], scale: [0.24, 0.24, 0.06], color: '#9fd4ea' },
    {
      type: 'cube',
      name: 'Chimney',
      position: [0.52, 2.2, -0.3],
      scale: [0.18, 0.5, 0.18],
      color: '#9b7d6a',
      roughness: 0.85,
    },
  ];
}

function car() {
  const wheels = [];
  [-0.68, 0.68].forEach((x) => {
    [-0.44, 0.44].forEach((z) => {
      wheels.push({
        type: 'cylinder',
        name: 'Wheel',
        position: [x, 0.3, z],
        rotation: [0, 0, Math.PI / 2],
        scale: [0.55, 0.26, 0.55],
        color: '#2c3138',
        roughness: 0.9,
      });
    });
  });
  return [
    { type: 'cube', name: 'Body', position: [0, 0.62, 0], scale: [1.35, 0.36, 0.88], color: SKIN, roughness: 0.35 },
    {
      type: 'cube',
      name: 'Cabin',
      position: [0, 0.95, -0.04],
      scale: [0.78, 0.34, 0.8],
      color: '#b9a5f2',
      roughness: 0.3,
    },
    ...wheels,
  ];
}

function chair() {
  const legs = [];
  [-0.26, 0.26].forEach((x) => {
    [-0.26, 0.26].forEach((z) => {
      legs.push({
        type: 'cylinder',
        name: 'Leg',
        position: [x, 0.25, z],
        scale: [0.07, 0.4, 0.07],
        color: '#c9b183',
        roughness: 0.7,
      });
    });
  });
  return [
    { type: 'cube', name: 'Seat', position: [0, 0.52, 0], scale: [0.66, 0.1, 0.66], color: '#e6cf9a', roughness: 0.6 },
    {
      type: 'cube',
      name: 'Back',
      position: [0, 0.86, -0.28],
      scale: [0.66, 0.55, 0.1],
      color: '#e6cf9a',
      roughness: 0.6,
    },
    ...legs,
  ];
}

function table() {
  const legs = [];
  [-0.6, 0.6].forEach((x) => {
    [-0.37, 0.37].forEach((z) => {
      legs.push({
        type: 'cylinder',
        name: 'Leg',
        position: [x, 0.35, z],
        scale: [0.07, 0.56, 0.07],
        color: BARK,
        roughness: 0.8,
      });
    });
  });
  return [
    { type: 'cube', name: 'Top', position: [0, 0.72, 0], scale: [1.5, 0.09, 0.95], color: '#c9a37a', roughness: 0.55 },
    ...legs,
  ];
}

function cloud() {
  return [
    { type: 'ball', name: 'Puff left', position: [-0.62, 0.78, 0], scale: [0.72, 0.62, 0.66], color: '#eef2f5', roughness: 1, smooth: true },
    { type: 'ball', name: 'Puff middle', position: [0, 0.92, 0.06], scale: [1.05, 0.82, 0.9], color: '#f7fafc', roughness: 1, smooth: true },
    { type: 'ball', name: 'Puff right', position: [0.68, 0.8, -0.04], scale: [0.7, 0.6, 0.64], color: '#eef2f5', roughness: 1, smooth: true },
    { type: 'ball', name: 'Puff top', position: [0.22, 1.28, -0.1], scale: [0.5, 0.5, 0.5], color: '#f7fafc', roughness: 1, smooth: true },
  ];
}

function flower() {
  const petals = [];
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    petals.push({
      type: 'ball',
      name: 'Petal',
      position: [Math.cos(angle) * 0.3, 1.12, Math.sin(angle) * 0.3],
      scale: [0.32, 0.26, 0.32],
      color: i % 2 ? '#f0a48c' : '#f6b9a6',
      smooth: true,
    });
  }
  return [
    { type: 'cylinder', name: 'Stem', position: [0, 0.49, 0], scale: [0.1, 0.75, 0.1], color: '#4fae7e', roughness: 0.8 },
    { type: 'ball', name: 'Leaf', position: [0.24, 0.6, 0], scale: [0.34, 0.14, 0.2], rotation: [0, 0, 0.5], color: LEAF },
    ...petals,
    { type: 'ball', name: 'Centre', position: [0, 1.12, 0], scale: [0.3, 0.28, 0.3], color: '#e6cf9a', smooth: true },
  ];
}

function robot() {
  return [
    { type: 'cube', name: 'Leg left', position: [-0.18, 0.22, 0], scale: [0.18, 0.4, 0.24], color: '#7f8b98', roughness: 0.5 },
    { type: 'cube', name: 'Leg right', position: [0.18, 0.22, 0], scale: [0.18, 0.4, 0.24], color: '#7f8b98', roughness: 0.5 },
    { type: 'cube', name: 'Body', position: [0, 0.72, 0], scale: [0.62, 0.55, 0.42], color: '#8fdcc4', roughness: 0.4 },
    { type: 'cube', name: 'Arm left', position: [-0.44, 0.74, 0], scale: [0.14, 0.42, 0.16], color: '#8fdcc4', roughness: 0.4 },
    { type: 'cube', name: 'Arm right', position: [0.44, 0.74, 0], scale: [0.14, 0.42, 0.16], color: '#8fdcc4', roughness: 0.4 },
    { type: 'cube', name: 'Head', position: [0, 1.32, 0], scale: [0.46, 0.36, 0.38], color: '#c9d1d9', roughness: 0.4 },
    { type: 'ball', name: 'Eye left', position: [-0.13, 1.36, 0.2], scale: [0.1, 0.1, 0.1], color: '#14171b', roughness: 0.2 },
    { type: 'ball', name: 'Eye right', position: [0.13, 1.36, 0.2], scale: [0.1, 0.1, 0.1], color: '#14171b', roughness: 0.2 },
    { type: 'cylinder', name: 'Antenna', position: [0, 1.6, 0], scale: [0.03, 0.14, 0.03], color: '#7f8b98' },
    { type: 'ball', name: 'Antenna tip', position: [0, 1.76, 0], scale: [0.13, 0.13, 0.13], color: SKIN, glow: 0.5, smooth: true },
  ];
}

function apple() {
  return [
    { type: 'ball', name: 'Fruit', position: [0, 0.76, 0], scale: [1.02, 1.02, 1.02], color: '#e05a4f', roughness: 0.35, smooth: true },
    { type: 'cylinder', name: 'Stem', position: [0, 1.48, 0], scale: [0.05, 0.16, 0.05], color: '#6b4a2a', roughness: 0.9 },
    {
      type: 'ball',
      name: 'Leaf',
      position: [0.2, 1.52, 0],
      rotation: [0, 0, 0.55],
      scale: [0.3, 0.1, 0.18],
      color: LEAF,
      roughness: 0.7,
    },
  ];
}

function beachBall() {
  return [
    { type: 'ball', name: 'Ball', position: [0, 0.74, 0], color: '#f7fafc', roughness: 0.35, smooth: true },
    {
      type: 'ring',
      name: 'Band round',
      position: [0, 0.74, 0],
      rotation: [-Math.PI / 2, 0, 0],
      scale: [0.96, 0.96, 0.42],
      color: '#8fdcc4',
      roughness: 0.4,
      smooth: true,
    },
    {
      type: 'ring',
      name: 'Band upright',
      position: [0, 0.74, 0],
      scale: [0.96, 0.96, 0.42],
      color: SKIN,
      roughness: 0.4,
      smooth: true,
    },
  ];
}

export const READY_OBJECTS = [
  { id: 'tree', name: 'Tree', icon: 'tree', keywords: 'plant forest leaf trunk', build: tree },
  { id: 'house', name: 'House', icon: 'house', keywords: 'home building roof cottage', build: house },
  { id: 'car', name: 'Car', icon: 'car', keywords: 'vehicle wheels drive road', build: car },
  { id: 'chair', name: 'Chair', icon: 'chair', keywords: 'seat furniture table', build: chair },
  { id: 'table', name: 'Table', icon: 'table', keywords: 'furniture desk legs', build: table },
  { id: 'cloud', name: 'Cloud', icon: 'cloud', keywords: 'sky weather puff soft', build: cloud },
  { id: 'flower', name: 'Flower', icon: 'flower', keywords: 'plant petals garden stem', build: flower },
  { id: 'robot', name: 'Robot', icon: 'robot', keywords: 'character machine face', build: robot },
  { id: 'apple', name: 'Apple', icon: 'apple', keywords: 'fruit food red', build: apple },
  { id: 'beach-ball', name: 'Beach ball', icon: 'ball', keywords: 'ball toy stripes play', build: beachBall },
];

export function readyObject(id) {
  return READY_OBJECTS.find((object) => object.id === id) ?? null;
}
