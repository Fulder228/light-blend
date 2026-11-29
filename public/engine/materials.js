/** Material helpers: the beginner palette, presets and how a node becomes a material. */
import * as THREE from 'three';
import { applyTexture } from './textures.js';

/** Content palette - deliberately muted so the lime stays a UI signal. */
export const SWATCHES = [
  '#c9d1d9',
  '#f5f3ee',
  '#8f9aa6',
  '#4a535e',
  '#8fdcc4',
  '#f0a48c',
  '#b9a5f2',
  '#e6cf9a',
];

export const DEFAULTS = {
  color: '#c9d1d9',
  metalness: 0.1,
  roughness: 0.45,
  opacity: 1,
  glow: 0,
  texture: 'none',
  texScale: 1,
  texRotation: 0,
  texRepeatX: 1,
  texRepeatY: 1,
};

/**
 * Ten starting points. Each one is a full look - colour, surface, glow and,
 * where it helps, a built-in texture - so "Wood" is one click, not five.
 */
export const MATERIAL_PRESETS = [
  {
    id: 'plastic',
    label: 'Plastic',
    color: '#f0a48c',
    metalness: 0,
    roughness: 0.28,
    opacity: 1,
    glow: 0,
    texture: 'none',
  },
  {
    id: 'metal',
    label: 'Metal',
    color: '#aab4c0',
    metalness: 0.95,
    roughness: 0.26,
    opacity: 1,
    glow: 0,
    texture: 'none',
  },
  {
    id: 'gold',
    label: 'Gold',
    color: '#e8b75c',
    metalness: 1,
    roughness: 0.18,
    opacity: 1,
    glow: 0,
    texture: 'none',
  },
  {
    id: 'glass',
    label: 'Glass',
    color: '#cfeef7',
    metalness: 0,
    roughness: 0.04,
    opacity: 0.3,
    glow: 0,
    texture: 'none',
  },
  {
    id: 'rubber',
    label: 'Rubber',
    color: '#3d434b',
    metalness: 0,
    roughness: 0.88,
    opacity: 1,
    glow: 0,
    texture: 'none',
  },
  {
    id: 'wood',
    label: 'Wood',
    color: '#c08a5a',
    metalness: 0,
    roughness: 0.68,
    opacity: 1,
    glow: 0,
    texture: 'wood',
  },
  {
    id: 'stone',
    label: 'Stone',
    color: '#a8a49b',
    metalness: 0,
    roughness: 0.9,
    opacity: 1,
    glow: 0,
    texture: 'noise',
  },
  {
    id: 'water',
    label: 'Water-like',
    color: '#79c8e8',
    metalness: 0.18,
    roughness: 0.05,
    opacity: 0.58,
    glow: 0,
    texture: 'noise',
  },
  {
    id: 'glow',
    label: 'Glowing',
    color: '#ffe36e',
    metalness: 0,
    roughness: 0.42,
    opacity: 1,
    glow: 0.85,
    texture: 'none',
  },
  {
    id: 'clay',
    label: 'Matte clay',
    color: '#d3a189',
    metalness: 0,
    roughness: 0.96,
    opacity: 1,
    glow: 0,
    texture: 'none',
  },
];

/** The preset a node currently matches, or null when its look is custom. */
export function matchingPreset(node) {
  if (!node) return null;
  const color = String(node.color || DEFAULTS.color).toLowerCase();
  const texture = node.texture || 'none';
  return (
    MATERIAL_PRESETS.find(
      (preset) =>
        preset.color.toLowerCase() === color &&
        Math.abs((node.metalness ?? DEFAULTS.metalness) - preset.metalness) < 0.011 &&
        Math.abs((node.roughness ?? DEFAULTS.roughness) - preset.roughness) < 0.011 &&
        Math.abs((node.opacity ?? 1) - preset.opacity) < 0.011 &&
        Math.abs((node.glow ?? 0) - preset.glow) < 0.011 &&
        texture === preset.texture
    ) || null
  );
}

function paint(material, node) {
  // Painted shapes carry their base colour in the vertex colours instead, so the
  // material has to stay white or the paint would be multiplied twice.
  const painted = Array.isArray(node.splats) && node.splats.length > 0;
  material.color.set(painted ? '#ffffff' : node.color || DEFAULTS.color);

  if (material.vertexColors !== painted) {
    material.vertexColors = painted;
    material.needsUpdate = true;
  }
  material.metalness = node.metalness ?? DEFAULTS.metalness;
  material.roughness = node.roughness ?? DEFAULTS.roughness;
  const opacity = node.opacity ?? 1;
  material.opacity = opacity;
  // Transparency changes the shader, so only touch the flag when it moves.
  const transparent = opacity < 0.999;
  if (material.transparent !== transparent) {
    material.transparent = transparent;
    material.needsUpdate = true;
  }

  // Glow is an emission of the shape's own colour: it keeps its hue in the
  // dark instead of turning into a white blob.
  const glow = Math.min(1, Math.max(0, Number(node.glow) || 0));
  material.emissive.set(node.color || DEFAULTS.color);
  material.emissiveIntensity = glow * 1.5;

  applyTexture(material, node);
}

export function createMaterial(node) {
  const material = new THREE.MeshStandardMaterial();
  material.name = 'lb-material';
  paint(material, node);
  return material;
}

/** Push the node's current look onto an existing material. */
export function applyMaterial(material, node) {
  if (!material) return;
  paint(material, node);
}

/** next swatch in the rotation, so stacked shapes read as separate objects */
let swatchIndex = 0;
export function nextSwatch() {
  const color = SWATCHES[swatchIndex % SWATCHES.length];
  swatchIndex += 1;
  return color;
}
