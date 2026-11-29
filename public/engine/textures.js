/**
 * Textures: eight small procedural patterns drawn on a canvas once, plus any
 * image the user uploads.
 *
 * Every pattern is painted in neutral greys, because a texture multiplies the
 * shape's colour — a grey pattern takes on any colour while keeping its detail.
 * Patterns are drawn from a fixed seed, so the same texture looks the same on
 * every reload (and in a GLB export).
 */
import * as THREE from 'three';

const SIZE = 256;
const baseCache = new Map();
const swatchCache = new Map();

export const TEXTURE_KINDS = [
  { id: 'checker', label: 'Checker' },
  { id: 'stripes', label: 'Stripes' },
  { id: 'dots', label: 'Dots' },
  { id: 'noise', label: 'Noise' },
  { id: 'wood', label: 'Wood' },
  { id: 'marble', label: 'Marble' },
  { id: 'brick', label: 'Brick' },
  { id: 'grass', label: 'Grass' },
];

const LIGHT = '#eae7df';
const DARK = '#828892';

/* --- tiny deterministic noise -------------------------------------------- */

function hash2(x, y) {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

/** Smooth value noise: cheap, deterministic, and good enough for grain. */
function noiseAt(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

/** Paint one pixel per cell from a function that returns a grey level 0-255. */
function pixels(ctx, size, shade) {
  const image = ctx.createImageData(size, size);
  const data = image.data;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const value = Math.max(0, Math.min(255, Math.round(shade(x / size, y / size))));
      const at = (y * size + x) * 4;
      data[at] = value;
      data[at + 1] = value;
      data[at + 2] = value;
      data[at + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

/* --- the eight patterns --------------------------------------------------- */

function checker(ctx, size) {
  const cells = 6;
  const step = size / cells;
  ctx.fillStyle = LIGHT;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = DARK;
  for (let y = 0; y < cells; y += 1) {
    for (let x = 0; x < cells; x += 1) {
      if ((x + y) % 2 === 0) ctx.fillRect(x * step, y * step, step, step);
    }
  }
}

function stripes(ctx, size) {
  ctx.fillStyle = LIGHT;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = DARK;
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate(-Math.PI / 4);
  const band = size / 8;
  for (let x = -size * 1.5; x < size * 1.5; x += band * 2) {
    ctx.fillRect(x, -size * 1.5, band, size * 3);
  }
  ctx.restore();
}

function dots(ctx, size) {
  ctx.fillStyle = LIGHT;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = DARK;
  const step = size / 4;
  const radius = size / 16;
  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col < 5; col += 1) {
      const x = col * step + (row % 2 ? step / 2 : 0);
      const y = row * step;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function noise(ctx, size) {
  pixels(ctx, size, (nx, ny) => 150 + (noiseAt(nx * 9, ny * 9) * 0.6 + noiseAt(nx * 26, ny * 26) * 0.4) * 100);
}

function wood(ctx, size) {
  pixels(ctx, size, (nx, ny) => {
    const wobble = Math.sin(ny * 9 + Math.sin(ny * 3.3) * 1.4) * 0.055;
    const ring = Math.sin((nx + wobble) * 34) * 0.5 + 0.5;
    const grain = Math.pow(ring, 3) * 0.5 + noiseAt(nx * 70, ny * 10) * 0.14;
    return 152 + grain * 96;
  });
}

function marble(ctx, size) {
  pixels(ctx, size, (nx, ny) => {
    const swirl = noiseAt(nx * 3.2, ny * 3.2) * 4;
    const vein = Math.abs(Math.sin(nx * 4.2 + swirl + ny * 2.4));
    return 236 - Math.pow(1 - vein, 9) * 128;
  });
}

function brick(ctx, size) {
  const rows = 6;
  const cols = 3;
  const gap = size / 52;
  const brickH = size / rows;
  const brickW = size / cols;
  ctx.fillStyle = '#6f757e';
  ctx.fillRect(0, 0, size, size);
  const shade = (index) => 196 + ((index * 37) % 48);
  for (let row = 0; row < rows; row += 1) {
    const offset = row % 2 ? -brickW / 2 : 0;
    for (let col = 0; col < cols + 1; col += 1) {
      const value = shade(row * 7 + col);
      ctx.fillStyle = `rgb(${value}, ${value}, ${value})`;
      ctx.fillRect(
        col * brickW + offset + gap,
        row * brickH + gap,
        brickW - gap * 2,
        brickH - gap * 2
      );
    }
  }
}

function grass(ctx, size) {
  pixels(ctx, size, (nx, ny) => {
    const blades = noiseAt(nx * 70, ny * 3.2) * 0.65 + noiseAt(nx * 26, ny * 12) * 0.35;
    const tip = Math.sin(ny * 21 + noiseAt(nx * 12, ny) * 6) * 0.5 + 0.5;
    return 120 + blades * 95 + tip * 20;
  });
}

const PAINTERS = { checker, stripes, dots, noise, wood, marble, brick, grass };

function paint(kind, size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  PAINTERS[kind](ctx, size);
  return canvas;
}

/** A small data URL of a pattern, used for the thumbnails in the panel. */
export function textureSwatch(kind) {
  if (!PAINTERS[kind]) return '';
  if (!swatchCache.has(kind)) swatchCache.set(kind, paint(kind, 64).toDataURL());
  return swatchCache.get(kind);
}

/* --- turning a node's texture settings into a Three.js texture ------------ */

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function baseTexture(kind) {
  if (!baseCache.has(kind)) {
    const texture = new THREE.CanvasTexture(paint(kind, SIZE));
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    baseCache.set(kind, texture);
  }
  return baseCache.get(kind);
}

function imageTexture(dataUrl) {
  const texture = new THREE.Texture();
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const image = new Image();
  image.onload = () => {
    texture.image = image;
    texture.needsUpdate = true;
  };
  image.src = dataUrl;
  return texture;
}

/**
 * Give a material the texture its node asks for, reusing the texture already on
 * the material when the pattern has not changed so slider drags stay cheap.
 */
export function applyTexture(material, node) {
  const kind = node?.texture;
  const hasTexture = kind && kind !== 'none' && (kind !== 'image' || !!node.texImage);

  if (!hasTexture) {
    if (material.map) {
      material.map.dispose();
      material.map = null;
      material.needsUpdate = true;
    }
    return;
  }

  const source = kind === 'image' ? `image:${node.texImage.slice(-64)}` : kind;
  if (!material.map || material.map.userData.source !== source) {
    if (material.map) material.map.dispose();
    const texture = kind === 'image' ? imageTexture(node.texImage) : baseTexture(kind).clone();
    texture.userData.source = source;
    // An uploaded image marks itself ready when it finishes decoding; a canvas
    // is ready now. Marking an empty image would upload nothing.
    if (kind !== 'image') texture.needsUpdate = true;
    material.map = texture;
    material.needsUpdate = true;
  }

  const map = material.map;
  const scale = clamp(Number(node.texScale ?? 1) || 1, 0.25, 4);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.center.set(0.5, 0.5);
  map.repeat.set(
    clamp(Number(node.texRepeatX ?? 1) || 1, 1, 8) * scale,
    clamp(Number(node.texRepeatY ?? 1) || 1, 1, 8) * scale
  );
  map.rotation = ((Number(node.texRotation) || 0) * Math.PI) / 180;
}

/** Read a picked image, shrink it to a handy size and keep it as a data URL. */
export function imageFileToDataUrl(file, max = 384) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('That image could not be read.'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('That file is not an image.'));
      image.onload = () => {
        const ratio = Math.min(1, max / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * ratio));
        canvas.height = Math.max(1, Math.round(image.height * ratio));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
