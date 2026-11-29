/**
 * Shape reshaping: gentle vertex deformations driven by numbers on the node.
 *
 * Bend leans the shape over, Twist wrings it, Taper narrows it towards the top,
 * Stretch and Squash trade height for width, and Wave ripples the sides.
 *
 * Sculpt dents are stored in the shape's own *undeformed* space and pushed in
 * before any of the sliders run, so bending or tapering afterwards carries the
 * dents along with the surface instead of sliding them out from under it.
 * Painted colour is stored the same way: soft dabs of colour in the shape's own
 * space, blended into the vertex colours at build time.
 *
 * Everything here is a function of the node's numbers, which means undo, project
 * files, autosave and GLB export all carry a sculpted or painted shape for free.
 */
import * as THREE from 'three';

const RADIANS = Math.PI / 180;
const PERCENT = 1 / 100;

/** Rotate a point in its own plane and hand the pair back. */
function turn(u, v, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [u * cos - v * sin, u * sin + v * cos];
}

/**
 * Recomputing normals leaves degenerate vertices (a pole, or a collapsed dent)
 * with no direction at all, which shades black and makes GLB exporters warn.
 * Point those out from the middle of the shape instead.
 */
function repairNormals(geometry) {
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  let repaired = false;

  for (let i = 0; i < normal.count; i += 1) {
    if (Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) > 1e-4) continue;
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const length = Math.hypot(x, y, z) || 1;
    normal.setXYZ(i, x / length, y / length, z / length);
    repaired = true;
  }

  if (repaired) normal.needsUpdate = true;
}

/** Smooth 0→1 falloff so a dent has no hard rim. */
function smoothFalloff(distance, radius) {
  const t = Math.max(0, 1 - distance / radius);
  return t * t * (3 - 2 * t);
}

/*
 * Dents and dabs, and the grid that makes them cheap.
 *
 * A dent or a dab only reaches the vertices around it, but a stroke can leave
 * hundreds of them, and testing every one against every vertex is what made a
 * heavy shape crawl. Both lists are bucketed into a fine grid by the same code
 * and only grow by the new entries, because a stroke appends and never edits.
 */
const grids = new WeakMap();
const CELL_MIN = 0.12;
const CELL_MAX = 0.6;
const DENT_STRIDE = 9; // px, py, pz, nx, ny, nz, radius, strength, unused
const SPLAT_STRIDE = 8; // px, py, pz, radius, r, g, b, opacity
/** Deepest a hollow may go, as a share of the shape's own width or height. */
const MAX_DENT_DEPTH = 0.15;

function cellSizeFor(maxRadius) {
  return Math.max(CELL_MIN, Math.min(CELL_MAX, maxRadius * 0.7));
}

/** Integer cell key: string keys cost more than the distance tests saved. */
function cellKey(ix, iy, iz) {
  return (ix + 512) * 1048576 + (iy + 512) * 1024 + (iz + 512);
}

/** Walk every grid cell a round thing reaches, handing out the cell keys. */
function eachCell(point, radius, cell, visit) {
  const x0 = Math.floor((point[0] - radius) / cell);
  const x1 = Math.floor((point[0] + radius) / cell);
  const y0 = Math.floor((point[1] - radius) / cell);
  const y1 = Math.floor((point[1] + radius) / cell);
  const z0 = Math.floor((point[2] - radius) / cell);
  const z1 = Math.floor((point[2] + radius) / cell);

  for (let ix = x0; ix <= x1; ix += 1) {
    for (let iy = y0; iy <= y1; iy += 1) {
      for (let iz = z0; iz <= z1; iz += 1) visit(cellKey(ix, iy, iz));
    }
  }
}

/** File one dent or dab under every cell it reaches. */
function touchCells(state, point, radius, index) {
  eachCell(point, radius, state.cell, (key) => {
    const bucket = state.buckets.get(key);
    if (bucket) bucket.push(index);
    else state.buckets.set(key, [index]);
  });
}

/**
 * Bucket an append-only list into cells, keeping the grid on the list itself so
 * a stroke extends it by the new entries instead of rebuilding it every frame.
 * `write` fills one row of the float data and any extra state the list needs.
 */
function gridFor(items, stride, write) {
  let state = grids.get(items);
  if (state && state.count > items.length) state = null; // undo or a reset shrank it
  if (state && state.count === items.length && state.cell) return state;

  let maxRadius = 0;
  for (let i = 0; i < items.length; i += 1) {
    if (items[i].r > maxRadius) maxRadius = items[i].r;
  }
  const cell = cellSizeFor(maxRadius);

  if (!state || !state.cell || Math.abs(cell - state.cell) > 1e-6) {
    state = {
      count: 0,
      cell,
      maxStrength: 0,
      buckets: new Map(),
      data: new Float32Array(items.length * stride),
    };
  } else if (state.data.length < items.length * stride) {
    const grown = new Float32Array(items.length * stride);
    grown.set(state.data);
    state.data = grown;
  }

  for (let i = state.count; i < items.length; i += 1) {
    write(state, items[i], i);
    touchCells(state, items[i].p, items[i].r, i);
  }
  state.count = items.length;
  grids.set(items, state);
  return state;
}

function writeDent(state, dent, index) {
  const base = index * DENT_STRIDE;
  state.data[base] = dent.p[0];
  state.data[base + 1] = dent.p[1];
  state.data[base + 2] = dent.p[2];
  state.data[base + 3] = dent.n[0];
  state.data[base + 4] = dent.n[1];
  state.data[base + 5] = dent.n[2];
  state.data[base + 6] = dent.r;
  state.data[base + 7] = dent.s;
  if (Math.abs(dent.s) > state.maxStrength) state.maxStrength = Math.abs(dent.s);
}

/**
 * Push every dent into the vertex buffer, one grid cell at a time.
 *
 * The dents add up as one depth per vertex and move it along its own normal,
 * rather than each dent pushing in its own direction. Blending directions pushes
 * a vertex sideways whenever the dents around it sit on a curve, which pulls the
 * surface over itself: a heavy drag then folds the rim and shows the inside of
 * the mesh through the tear.
 */
function applyDents(position, normal, dents, ceiling) {
  if (!dents.length) return;

  const { cell, buckets, data, maxStrength } = gridFor(dents, DENT_STRIDE, writeDent);
  // Dents add up where they overlap, and one drag can leave four of them under a
  // single vertex: left alone that drills through the shape. One press is worth
  // its own strength, going over the spot again may reach twice that, and no
  // hollow may ever be deeper than about a sixth of the shape.
  const depthLimit = Math.min(ceiling, maxStrength * 2);

  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const bucket = buckets.get(
      cellKey(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell))
    );
    if (!bucket) continue;

    let depth = 0;
    for (let d = 0; d < bucket.length; d += 1) {
      const base = bucket[d] * DENT_STRIDE;
      const radius = data[base + 6];
      const rx = x - data[base];
      const ry = y - data[base + 1];
      const rz = z - data[base + 2];
      const distanceSq = rx * rx + ry * ry + rz * rz;
      if (distanceSq > radius * radius) continue;
      depth += smoothFalloff(Math.sqrt(distanceSq), radius) * data[base + 7];
    }

    if (depth) {
      // Ease towards the limit instead of cutting at it: a hard clamp puts every
      // heavily worked vertex at exactly the same depth, which reads as a flat
      // plate with a crease round it. Easing keeps the shallow parts untouched
      // and lets the deep ones approach the limit without ever reaching it.
      const eased = depthLimit * Math.tanh(depth / depthLimit);
      position.setXYZ(
        i,
        x + normal.getX(i) * eased,
        y + normal.getY(i) * eased,
        z + normal.getZ(i) * eased
      );
    }
  }
}

/*
 * Painted colour.
 *
 * A dab is a point, a radius, a colour and an opacity, all in the shape's own
 * space. A vertex takes its shape colour and blends towards every dab that
 * reaches it, so the paint follows the surface through a reshape instead of
 * being pinned to vertices that a changed curve detail would renumber.
 */
const linearCache = new Map();

/** sRGB channel → the linear value a vertex colour needs. */
function linearChannel(value) {
  const c = Math.max(0, Math.min(1, value / 255));
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linearColor(hex) {
  const key = String(hex || '#c9d1d9').toLowerCase().replace('#', '');
  const cached = linearCache.get(key);
  if (cached) return cached;

  const full = key.length === 3 ? key.split('').map((part) => part + part).join('') : key;
  const color = [
    linearChannel(parseInt(full.slice(0, 2), 16) || 0),
    linearChannel(parseInt(full.slice(2, 4), 16) || 0),
    linearChannel(parseInt(full.slice(4, 6), 16) || 0),
  ];
  linearCache.set(key, color);
  return color;
}

function writeSplat(state, splat, index) {
  const base = index * SPLAT_STRIDE;
  const [r, g, b] = linearColor(splat.c);
  state.data[base] = splat.p[0];
  state.data[base + 1] = splat.p[1];
  state.data[base + 2] = splat.p[2];
  state.data[base + 3] = splat.r;
  state.data[base + 4] = r;
  state.data[base + 5] = g;
  state.data[base + 6] = b;
  state.data[base + 7] = splat.a ?? 1;
}

/**
 * A brush needs a solid middle: fading from the very centre makes every dab an
 * airbrush and a stroke reads as a smudge. The inner part of the dab is solid
 * and only the outer rim fades, which is what makes an edge look painted.
 */
function paintFalloff(distance, radius) {
  const t = Math.max(0, 1 - distance / radius);
  const rim = t < 0.5 ? t / 0.5 : 1;
  return rim * rim * (3 - 2 * rim);
}

/** Blend one vertex towards the dabs that reach it. */
function blendVertex(colors, i, x, y, z, base, bucket, data) {
  let weight = 0;
  let r = 0;
  let g = 0;
  let b = 0;

  if (bucket) {
    for (let d = 0; d < bucket.length; d += 1) {
      const at = bucket[d] * SPLAT_STRIDE;
      const radius = data[at + 3];
      const dx = x - data[at];
      const dy = y - data[at + 1];
      const dz = z - data[at + 2];
      const distanceSq = dx * dx + dy * dy + dz * dz;
      if (distanceSq > radius * radius) continue;
      const reach = paintFalloff(Math.sqrt(distanceSq), radius) * data[at + 7];
      weight += reach;
      r += data[at + 4] * reach;
      g += data[at + 5] * reach;
      b += data[at + 6] * reach;
    }
  }

  // Dabs overlap along a stroke, so the middle of one is solid paint while its
  // edges fade out; a second pass only has those soft edges left to fill.
  if (weight > 0) {
    const coverage = Math.min(1, weight);
    colors.setXYZ(
      i,
      base[0] + (r / weight - base[0]) * coverage,
      base[1] + (g / weight - base[1]) * coverage,
      base[2] + (b / weight - base[2]) * coverage
    );
  } else {
    colors.setXYZ(i, base[0], base[1], base[2]);
  }
}

/*
 * Repainting a stroke.
 *
 * A dab only reaches the vertices around it, so a stroke that appends one dab
 * per frame should not walk the whole shape. Each geometry keeps the inverse of
 * the dab grid: its own vertices bucketed by the same cells. A new dab then
 * finds the few vertices it touches, and a stamp array keeps a vertex that two
 * new dabs both reach from being blended twice.
 */
const vertexGrids = new WeakMap();
let paintStamp = 0;

function vertexGridFor(geometry, base, cell) {
  const cached = vertexGrids.get(geometry);
  if (cached && cached.cell === cell) return cached;

  const count = geometry.attributes.position.count;
  const entries = new Map();
  for (let i = 0; i < count; i += 1) {
    const key = cellKey(
      Math.floor(base[i * 3] / cell),
      Math.floor(base[i * 3 + 1] / cell),
      Math.floor(base[i * 3 + 2] / cell)
    );
    const bucket = entries.get(key);
    if (bucket) bucket.push(i);
    else entries.set(key, [i]);
  }

  const fresh = { cell, entries, marks: new Uint32Array(count) };
  vertexGrids.set(geometry, fresh);
  return fresh;
}

/**
 * Colour a geometry from the node's dabs.
 *
 * `from` is the first dab this geometry has not blended yet. A stroke only ever
 * appends dabs, so just the surface around the new ones changes and the rest of
 * the colour buffer is left alone. Passing 0 — or painting a geometry that has
 * no colours, a new brush colour, or fewer dabs than before — blends the whole
 * shape from scratch.
 */
export function extendPaint(geometry, node, from = 0) {
  const splats = Array.isArray(node.splats) ? node.splats : [];
  if (!splats.length) {
    if (geometry.attributes.color) geometry.deleteAttribute('color');
    return;
  }

  const positions = geometry.attributes.position;
  // Distances are measured on the clean shape: the dabs were placed there, and
  // the sliders move vertices but must never drag the paint along with them.
  const base = geometry.userData.base ?? positions.array;
  const { cell, buckets, data } = gridFor(splats, SPLAT_STRIDE, writeSplat);
  const shape = linearColor(node.color);

  let colors = geometry.attributes.color;
  const whole = !colors || from <= 0 || from > splats.length;

  if (whole) {
    colors = new THREE.Float32BufferAttribute(new Float32Array(positions.count * 3), 3);
    geometry.setAttribute('color', colors);
    for (let i = 0; i < positions.count; i += 1) {
      const x = base[i * 3];
      const y = base[i * 3 + 1];
      const z = base[i * 3 + 2];
      const bucket = buckets.get(
        cellKey(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell))
      );
      blendVertex(colors, i, x, y, z, shape, bucket, data);
    }
  } else {
    const grid = vertexGridFor(geometry, base, cell);
    paintStamp += 1;
    for (let s = from; s < splats.length; s += 1) {
      eachCell(splats[s].p, splats[s].r, cell, (key) => {
        const found = grid.entries.get(key);
        if (!found) return;
        const bucket = buckets.get(key);
        for (let k = 0; k < found.length; k += 1) {
          const i = found[k];
          if (grid.marks[i] === paintStamp) continue;
          grid.marks[i] = paintStamp;
          blendVertex(colors, i, base[i * 3], base[i * 3 + 1], base[i * 3 + 2], shape, bucket, data);
        }
      });
    }
  }

  colors.needsUpdate = true;
}

/**
 * Deform a copy of `geometry`, or hand it back untouched when the node asks for
 * nothing. Either way the caller's cached geometry is never edited.
 */
export function applyDeform(geometry, node) {
  const bend = (Number(node.bend) || 0) * RADIANS;
  const twist = (Number(node.twist) || 0) * RADIANS;
  const taper = (Number(node.taper) || 0) * PERCENT;
  const stretch = (Number(node.stretch) || 0) * PERCENT;
  const squash = (Number(node.squash) || 0) * PERCENT;
  const wave = (Number(node.wave) || 0) * PERCENT;
  const dents = Array.isArray(node.dents) ? node.dents : [];
  const splats = Array.isArray(node.splats) ? node.splats : [];

  if (!bend && !twist && !taper && !stretch && !squash && !wave && !dents.length && !splats.length) {
    return geometry;
  }

  const deformed = geometry.clone();
  const position = deformed.attributes.position;
  // Where every vertex sits before the dents and sliders: a repaint measures
  // dabs there, and the copy lets a later stroke reuse this same mesh.
  deformed.userData.base = Float32Array.from(geometry.attributes.position.array);

  if (splats.length) extendPaint(deformed, node, 0);

  // Paint alone changes no vertex: skip the normals and the sliders entirely.
  if (!bend && !twist && !taper && !stretch && !squash && !wave && !dents.length) {
    return deformed;
  }

  // Height for the falloffs comes from the clean shape, so adding a dent never
  // changes where "the top" is and dents cannot drift as they accumulate.
  deformed.computeBoundingBox();
  const { min, max } = deformed.boundingBox;
  const height = Math.max(1e-6, max.y - min.y);

  if (dents.length) {
    const extent = Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
    applyDents(position, deformed.attributes.normal, dents, extent * MAX_DENT_DEPTH);
  }

  // Stretch and squash both grow or shrink height about the base, and the sides
  // give back the volume so the shape does not just look scaled.
  const tall = 1 + stretch * 0.85 - squash * 0.6;
  const wide = 1 / Math.sqrt(Math.max(0.25, tall));

  for (let i = 0; i < position.count; i += 1) {
    let x = position.getX(i);
    let y = position.getY(i);
    let z = position.getZ(i);
    const t = (y - min.y) / height;

    if (wave) x += Math.sin(t * Math.PI * 4) * wave * 0.35;

    if (taper) {
      const narrow = Math.max(0.05, 1 - taper * t);
      x *= narrow;
      z *= narrow;
    }

    if (twist) {
      const turned = turn(x, z, -twist * t);
      x = turned[0];
      z = turned[1];
    }

    if (bend) {
      const leaned = turn(x, y - min.y, bend * t);
      x = leaned[0];
      y = leaned[1] + min.y;
    }

    if (tall !== 1) {
      y = min.y + (y - min.y) * tall;
      x *= wide;
      z *= wide;
    }

    position.setXYZ(i, x, y, z);
  }

  position.needsUpdate = true;
  deformed.computeVertexNormals();
  repairNormals(deformed);
  deformed.computeBoundingSphere();
  return deformed;
}
