/**
 * Scene model <-> Three.js sync.
 *
 * The model is a plain tree of nodes in the store. `sync()` reconciles that
 * tree into Three.js objects keyed by node id, so adding, deleting, grouping
 * and undoing are all just model edits followed by a sync.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { store } from './store.js';
import { SHAPES } from './objects.js';
import { createMaterial, applyMaterial, nextSwatch } from './materials.js';
import { applyDeform, extendPaint } from './deform.js';
import { viewport } from './viewport.js';

let root = null;
const objects = new Map(); // node id -> THREE.Object3D
let idSeq = 0;
const raycaster = new THREE.Raycaster();

export function initScene() {
  root = new THREE.Group();
  root.name = 'Light Blend scene';
  viewport.scene.add(root);
}

export function getRoot() {
  return root;
}

function newId() {
  idSeq += 1;
  return `n${idSeq.toString(36)}`;
}

function walkNames(list, used) {
  list.forEach((node) => {
    used.add(node.name);
    if (node.children && node.children.length) walkNames(node.children, used);
  });
}

/** "Cube 1", "Cube 2" ... without ever repeating a name. */
function uniqueName(label) {
  const used = new Set();
  walkNames(store.state.objects, used);
  let index = 1;
  while (used.has(`${label} ${index}`)) index += 1;
  return `${label} ${index}`;
}

export function makeNode(type) {
  const shape = SHAPES[type];
  return {
    id: newId(),
    type,
    name: uniqueName(shape.label),
    color: nextSwatch(),
    metalness: 0.1,
    roughness: 0.45,
    opacity: 1,
    glow: 0,
    texture: 'none',
    texScale: 1,
    texRotation: 0,
    texRepeatX: 1,
    texRepeatY: 1,
    position: [0, shape.rest, 0],
    rotation: [shape.rotX || 0, 0, 0],
    scale: [1, 1, 1],
    bend: 0,
    twist: 0,
    taper: 0,
    stretch: 0,
    squash: 0,
    wave: 0,
    visible: true,
    children: [],
  };
}

/* --- lookup --------------------------------------------------------------- */

export function findEntry(id, list = store.state.objects, parent = null) {
  for (let i = 0; i < list.length; i += 1) {
    const node = list[i];
    if (node.id === id) return { node, list, index: i, parent };
    if (node.children && node.children.length) {
      const hit = findEntry(id, node.children, node);
      if (hit) return hit;
    }
  }
  return null;
}

export function nodeById(id) {
  return findEntry(id)?.node ?? null;
}

export function object3d(id) {
  return objects.get(id) ?? null;
}

export function allNodes(list = store.state.objects, out = []) {
  list.forEach((node) => {
    out.push(node);
    if (node.children) allNodes(node.children, out);
  });
  return out;
}

/* --- creation / editing --------------------------------------------------- */

/**
 * Find a free spot on the floor so new objects never land inside each other.
 * `width` is the half-width of the thing being placed; wide assemblies claim
 * more room than a single shape.
 */
function freeSpotX(width = 1.15, gap = 1.7) {
  for (let step = 0; step < 16; step += 1) {
    const x = step * gap;
    const clash = store.state.objects.some(
      (n) => Math.hypot(n.position[0] - x, n.position[2]) < width
    );
    if (!clash) return x;
  }
  return 0;
}

export function addShape(type) {
  const node = makeNode(type);
  node.position = [freeSpotX(), SHAPES[type].rest, 0];

  store.state.objects.push(node);
  sync();
  setSelection([node.id]);
  store.emit('scene:change');
  return node;
}

/**
 * Add a ready-made object: its parts become children of one group, so it moves,
 * rotates and scales as a whole while each part keeps its own colour.
 */
export function addAssembly(label, parts) {
  if (!parts?.length) return null;
  const group = makeGroup(label, [freeSpotX(1.8, 3), 0, 0]);

  parts.forEach((part) => {
    const node = makeNode(part.type);
    if (part.name) node.name = part.name;
    if (part.position) node.position = [...part.position];
    if (part.rotation) node.rotation = [...part.rotation];
    if (part.scale) node.scale = [...part.scale];
    if (part.color) node.color = part.color;
    if (Number.isFinite(part.roughness)) node.roughness = part.roughness;
    if (Number.isFinite(part.metalness)) node.metalness = part.metalness;
    if (Number.isFinite(part.glow)) node.glow = part.glow;
    if (part.smooth) node.smooth = true;
    group.children.push(node);
  });

  store.state.objects.push(group);
  sync();
  setSelection([group.id]);
  store.emit('scene:change');
  return group;
}

/**
 * Geometry modifiers live on the node, so undo and project files carry them.
 * `smooth` rounds a cube and raises curve detail; `round` sets the cube radius;
 * `bend` and `twist` deform every shape in degrees.
 */
function geoSignature(node) {
  const bend = Math.round(Number(node.bend) || 0);
  const twist = Math.round(Number(node.twist) || 0);
  const reshape = [node.taper, node.stretch, node.squash, node.wave]
    .map((value) => Math.round(Number(value) || 0))
    .join(',');
  // `sculpt` counts brush changes and the dent count covers undo, reset and a
  // restored project, without comparing every dent's numbers. Paint is not in
  // here: colouring changes no vertex, so it keeps the mesh it already has.
  const dents = Array.isArray(node.dents) ? node.dents.length : 0;
  return `${node.type}|${node.smooth ? 's' : '-'}|${Number(node.round) || 0}|${bend}|${twist}|${reshape}|${node.sculpt || 0}|${dents}`;
}

/**
 * What changes only the colours: a new dab, a cleared or undone one, a new tint.
 * A painted shape mixes its colour into the vertex buffer, so recolouring it
 * needs a repaint where an unpainted one just takes the new material colour.
 */
function paintSignature(node) {
  const splats = Array.isArray(node.splats) ? node.splats.length : 0;
  return `${node.paint || 0}|${splats}|${splats ? String(node.color) : ''}`;
}

/** The shape before any reshape slider or dent touches it. */
function baseGeometryFor(node) {
  const shape = SHAPES[node.type];
  if (!shape) return new THREE.BufferGeometry();

  const smooth = node.smooth === true;
  const round = Math.max(0, Math.min(0.8, Number(node.round) || 0));

  return node.type === 'cube' && (smooth || round > 0)
    ? new RoundedBoxGeometry(1.2, 1.2, 1.2, 5, Math.min(0.58, round > 0 ? 0.02 + round * 0.68 : 0.16))
    : shape.geometry(smooth);
}

function geometryFor(node) {
  // The sliders edit vertices, so applyDeform hands back a copy we own.
  return applyDeform(baseGeometryFor(node), node);
}

/* --- sculpt space --------------------------------------------------------- */

/** What a dent map depends on: the shape and its sliders, never the dents. */
function deformSignature(node) {
  const reshape = [node.taper, node.stretch, node.squash, node.wave]
    .map((value) => Math.round(Number(value) || 0))
    .join(',');
  return `${node.type}|${node.smooth ? 's' : '-'}|${Number(node.round) || 0}|${Math.round(Number(node.bend) || 0)}|${Math.round(Number(node.twist) || 0)}|${reshape}`;
}

const dentMaps = new WeakMap();

/**
 * A table pairing the shape's own vertices with where they end up after the
 * reshape sliders. Built once per slider setting and reused for the rest of the
 * stroke, because a brush stroke adds many dents but changes no sliders.
 */
function dentMapFor(node) {
  const signature = deformSignature(node);
  const cached = dentMaps.get(node);
  if (cached && cached.signature === signature) return cached;

  const base = baseGeometryFor(node);
  const deformed = applyDeform(base, { ...node, dents: [] });
  const map = {
    signature,
    basePositions: Float32Array.from(base.attributes.position.array),
    baseNormals: Float32Array.from(base.attributes.normal?.array ?? []),
    deformedPositions: Float32Array.from(deformed.attributes.position.array),
  };
  if (deformed !== base) deformed.dispose();
  base.dispose();
  dentMaps.set(node, map);
  return map;
}

/**
 * Map a point picked on the rendered surface back to the shape's own space, so
 * a dent is stored where the surface really is and travels with it when a
 * slider changes afterwards.
 */
export function basePointFor(node, localPoint) {
  const map = dentMapFor(node);
  const vertices = map.deformedPositions;
  const [px, py, pz] = localPoint;
  let best = -1;
  let bestDistance = Infinity;

  for (let i = 0; i < vertices.length; i += 3) {
    const dx = vertices[i] - px;
    const dy = vertices[i + 1] - py;
    const dz = vertices[i + 2] - pz;
    const distance = dx * dx + dy * dy + dz * dz;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i;
    }
  }

  if (best < 0) return { point: [...localPoint], normal: [0, 1, 0] };

  const base = map.basePositions;
  const normals = map.baseNormals;
  const hasNormals = normals.length === vertices.length;
  const round = (value) => Number(value.toFixed(4));

  // Carrying the pointer's own offset across keeps the dent where the brush
  // touched. Snapping to the nearest vertex instead piles a whole drag onto the
  // same few spots, which stacks the depth up into spikes and rims.
  const offsetX = px - vertices[best];
  const offsetY = py - vertices[best + 1];
  const offsetZ = pz - vertices[best + 2];

  return {
    point: [
      round(base[best] + offsetX),
      round(base[best + 1] + offsetY),
      round(base[best + 2] + offsetZ),
    ],
    normal: hasNormals
      ? [round(normals[best]), round(normals[best + 1]), round(normals[best + 2])]
      : [0, 1, 0],
  };
}

/** Set geometry-modifier flags on the selection (groups have no geometry). */
export function setNodeModifier(ids, patch) {
  let changed = 0;
  ids.forEach((id) => {
    const entry = findEntry(id);
    if (!entry || entry.node.type === 'group') return;
    Object.assign(entry.node, patch);
    changed += 1;
  });
  if (!changed) return 0;
  sync();
  store.emit('scene:change');
  return changed;
}

/** Mirror the selection across the middle of the scene. */
export function mirrorSelection() {
  const ids = [...store.state.selection];
  if (!ids.length) return 0;
  const clones = [];

  ids.forEach((id) => {
    const entry = findEntry(id);
    if (!entry) return;
    const copy = cloneNode(entry.node);
    copy.name = uniqueName(`${entry.node.name.replace(/ (copy|mirror)( \d+)?$/, '')} mirror`);
    copy.position = [-copy.position[0], copy.position[1], copy.position[2]];
    // reflecting across x flips the handedness of y/z rotations
    copy.rotation = [copy.rotation[0], -copy.rotation[1], -copy.rotation[2]];
    entry.list.splice(entry.index + 1, 0, copy);
    clones.push(copy.id);
  });

  if (!clones.length) return 0;
  sync();
  setSelection(clones);
  store.emit('scene:change');
  return clones.length;
}

/** Spread copies of the selection evenly around a ring on the floor. */
export function circularCopies(count = 6) {
  const ids = [...store.state.selection];
  if (!ids.length) return 0;
  const total = Math.max(3, Math.min(12, Math.round(count) || 6));
  const clones = [];

  ids.forEach((id) => {
    const entry = findEntry(id);
    if (!entry) return;
    const node = entry.node;
    const [x, y, z] = node.position;
    const radius = Math.max(1.5, Math.hypot(x, z));
    const base = Math.atan2(z, x);
    const made = [];

    for (let i = 1; i < total; i += 1) {
      const angle = base + (Math.PI * 2 * i) / total;
      const copy = cloneNode(node);
      copy.name = uniqueName(`${node.name.replace(/ copy( \d+)?$/, '')} copy`);
      copy.position = [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
      copy.rotation = [node.rotation[0], node.rotation[1] + angle, node.rotation[2]];
      made.push(copy);
      clones.push(copy.id);
    }

    let at = entry.index + 1;
    made.forEach((copy) => {
      entry.list.splice(at, 0, copy);
      at += 1;
    });
  });

  if (!clones.length) return 0;
  sync();
  setSelection(clones);
  store.emit('scene:change');
  return clones.length;
}

export function updateNodes(ids, patch) {
  let repaint = false;
  ids.forEach((id) => {
    const entry = findEntry(id);
    if (!entry) return;
    Object.assign(entry.node, patch);
    if (patch.color !== undefined && entry.node.splats?.length) repaint = true;
    const obj = objects.get(id);
    if (obj && entry.node.type !== 'group' && obj.material) {
      applyMaterial(obj.material, entry.node);
    }
  });
  // A painted shape mixes its colour into the vertex buffer; recolour it there.
  if (repaint) sync();
  store.state.touchedMaterial = true;
  store.emit('scene:change');
}

/** Write transform numbers straight into the model, then rebuild Three.js. */
export function setTransform(id, patch) {
  const node = nodeById(id);
  if (!node) return;
  Object.assign(node, patch);
  sync();
  store.emit('scene:change');
}

export function renameNode(id, name) {
  const entry = findEntry(id);
  if (!entry) return;
  entry.node.name = name;
  store.emit('scene:change');
}

function cloneNode(node) {
  const copy = JSON.parse(JSON.stringify(node));
  copy.id = newId();
  if (copy.children) copy.children = copy.children.map((child) => cloneNode(child));
  return copy;
}

export function duplicateSelection() {
  const ids = [...store.state.selection];
  if (!ids.length) return 0;
  const clones = [];

  ids.forEach((id) => {
    const entry = findEntry(id);
    if (!entry) return;
    const copy = cloneNode(entry.node);
    copy.name = `${entry.node.name.replace(/ copy( \d+)?$/, '')} copy`;
    copy.position = [copy.position[0] + 1.2, copy.position[1], copy.position[2] + 0.6];
    entry.list.splice(entry.index + 1, 0, copy);
    clones.push(copy.id);
  });

  if (!clones.length) return 0;
  sync();
  setSelection(clones);
  store.emit('scene:change');
  return clones.length;
}

export function deleteSelection() {
  const ids = [...store.state.selection];
  if (!ids.length) return 0;
  let removed = 0;

  ids.forEach((id) => {
    const entry = findEntry(id);
    if (!entry) return;
    entry.list.splice(entry.index, 1);
    removed += 1;
  });

  if (!removed) return 0;
  setSelection([]);
  sync();
  store.emit('scene:change');
  return removed;
}

/** A group node with every default a new object needs. */
export function makeGroup(label, position = [0, 0, 0]) {
  return {
    id: newId(),
    type: 'group',
    name: uniqueName(label),
    color: '#c9d1d9',
    metalness: 0.1,
    roughness: 0.45,
    opacity: 1,
    glow: 0,
    texture: 'none',
    position: [...position],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    visible: true,
    children: [],
  };
}

/** Wrap two or more root shapes in one group the gizmo can move as a unit. */
export function groupSelection() {
  const ids = store.state.selection;
  const picked = store.state.objects.filter((node) => ids.includes(node.id));
  if (picked.length < 2) return { ok: false, reason: 'pick-two' };

  const center = picked.reduce(
    (acc, node) => {
      acc[0] += node.position[0] / picked.length;
      acc[1] += node.position[1] / picked.length;
      acc[2] += node.position[2] / picked.length;
      return acc;
    },
    [0, 0, 0]
  );

  const group = makeGroup('Group', center);

  picked.forEach((node) => {
    node.position = [
      node.position[0] - center[0],
      node.position[1] - center[1],
      node.position[2] - center[2],
    ];
    group.children.push(node);
  });

  store.state.objects = store.state.objects.filter((node) => !ids.includes(node.id));
  store.state.objects.push(group);

  sync();
  setSelection([group.id]);
  store.emit('scene:change');
  return { ok: true, name: group.name };
}

/** Take selected groups apart, baking the group transform into each child. */
export function ungroupSelection() {
  const groups = [...store.state.selection]
    .map((id) => findEntry(id)?.node)
    .filter((node) => node?.type === 'group');
  if (!groups.length) return { ok: false, reason: 'no-group' };

  const groupMatrix = new THREE.Matrix4();
  const childMatrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const euler = new THREE.Euler();
  const freed = [];

  groups.forEach((node) => {
    groupMatrix.compose(
      new THREE.Vector3().fromArray(node.position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler().fromArray(node.rotation)),
      new THREE.Vector3().fromArray(node.scale)
    );

    node.children.forEach((child) => {
      childMatrix.compose(
        new THREE.Vector3().fromArray(child.position),
        new THREE.Quaternion().setFromEuler(new THREE.Euler().fromArray(child.rotation)),
        new THREE.Vector3().fromArray(child.scale)
      );
      childMatrix.premultiply(groupMatrix);
      childMatrix.decompose(position, quaternion, scale);
      euler.setFromQuaternion(quaternion, 'XYZ');
      child.position = position.toArray();
      child.rotation = [euler.x, euler.y, euler.z];
      child.scale = scale.toArray();
      freed.push(child.id);
    });
  });

  // Re-look each group up: replacing one shifts the indices of the rest.
  groups.forEach((node) => {
    const entry = findEntry(node.id);
    if (entry) entry.list.splice(entry.index, 1, ...node.children);
  });

  sync();
  setSelection(freed);
  store.emit('scene:change');
  return { ok: true, count: freed.length, groups: groups.length };
}

export function setSelection(ids) {
  const valid = ids.filter((id) => !!findEntry(id));
  store.state.selection = valid;
  store.emit('selection:change', { selection: valid });
}

/* --- three.js reconciliation --------------------------------------------- */

function buildThreeObject(node) {
  if (node.type === 'group') {
    const group = new THREE.Group();
    group.userData.type = 'group';
    return group;
  }
  const shape = SHAPES[node.type];
  if (!shape) return new THREE.Group();
  const mesh = new THREE.Mesh(geometryFor(node), createMaterial(node));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.type = node.type;
  mesh.userData.geo = geoSignature(node);
  mesh.userData.paint = paintSignature(node);
  mesh.userData.splats = node.splats?.length || 0;
  mesh.userData.tint = node.splats?.length ? String(node.color) : '';
  return mesh;
}

function disposeThreeObject(obj) {
  obj.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((material) => material.dispose());
    }
  });
}

export function sync() {
  if (!root) return;
  const seen = new Set();

  const build = (node, parentObj) => {
    seen.add(node.id);
    let obj = objects.get(node.id);
    if (!obj || obj.userData.type !== node.type) {
      if (obj) {
        obj.removeFromParent();
        disposeThreeObject(obj);
      }
      obj = buildThreeObject(node);
      obj.userData.nodeId = node.id;
      objects.set(node.id, obj);
    }

    if (obj.parent !== parentObj) parentObj.add(obj);
    obj.userData.nodeId = node.id;
    // GLB export writes this name into the file, so a student opening their
    // model elsewhere still finds "Head" and "Hat" instead of mesh_0.
    obj.name = node.name;

    // modifiers or an undo changed the geometry recipe: rebuild in place
    if (obj.isMesh) {
      const signature = geoSignature(node);
      if (obj.userData.geo !== signature) {
        obj.geometry.dispose();
        obj.geometry = geometryFor(node);
        obj.userData.geo = signature;
        obj.userData.paint = paintSignature(node);
        obj.userData.splats = node.splats?.length || 0;
        obj.userData.tint = node.splats?.length ? String(node.color) : '';
      } else if (obj.userData.paint !== paintSignature(node)) {
        // A stroke appends dabs, so only the surface around the newest ones is
        // recoloured and the rest of the mesh and its colour buffer survive. A
        // new brush colour or a removed dab repaints every vertex.
        const tint = node.splats?.length ? String(node.color) : '';
        extendPaint(obj.geometry, node, obj.userData.tint === tint ? obj.userData.splats : 0);
        obj.userData.paint = paintSignature(node);
        obj.userData.splats = node.splats?.length || 0;
        obj.userData.tint = tint;
      }
    }
    obj.position.fromArray(node.position);
    obj.rotation.set(node.rotation[0], node.rotation[1], node.rotation[2]);
    obj.scale.fromArray(node.scale);
    obj.visible = node.visible !== false;
    if (node.type !== 'group' && obj.material) applyMaterial(obj.material, node);

    (node.children || []).forEach((child) => build(child, obj));
  };

  store.state.objects.forEach((node) => build(node, root));

  for (const [id, obj] of objects) {
    if (!seen.has(id)) {
      obj.removeFromParent();
      disposeThreeObject(obj);
      objects.delete(id);
    }
  }
}

/* --- picking & bounds ----------------------------------------------------- */

export function raycast(clientX, clientY) {
  const canvas = document.querySelector('#viewport canvas');
  if (!canvas || !root) return null;
  const rect = canvas.getBoundingClientRect();
  const pointer = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  raycaster.setFromCamera(pointer, viewport.camera);
  const hits = raycaster.intersectObjects(root.children, true);
  for (const hit of hits) {
    let obj = hit.object;
    while (obj && !obj.userData.nodeId) obj = obj.parent;
    if (obj && obj.userData.nodeId) return obj.userData.nodeId;
  }
  return null;
}

/**
 * Where a pointer hits one specific mesh, in that mesh's own coordinates.
 * Sculpt dents are stored in this space, so a moved or turned shape keeps them.
 */
export function pickPoint(id, clientX, clientY) {
  const obj = objects.get(id);
  const canvas = document.querySelector('#viewport canvas');
  if (!obj || !obj.isMesh || !canvas) return null;

  const rect = canvas.getBoundingClientRect();
  const pointer = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  raycaster.setFromCamera(pointer, viewport.camera);
  const hit = raycaster.intersectObject(obj, false)[0];
  if (!hit) return null;

  const point = obj.worldToLocal(hit.point.clone());
  const normal = hit.face ? hit.face.normal.clone().normalize() : new THREE.Vector3(0, 1, 0);
  return { point: point.toArray(), normal: normal.toArray() };
}

export function selectionBox() {
  const box = new THREE.Box3();
  store.state.selection.forEach((id) => {
    const obj = objects.get(id);
    if (obj) box.expandByObject(obj);
  });
  return box;
}

export function sceneBox() {
  const box = new THREE.Box3();
  if (root) box.setFromObject(root);
  return box;
}

/* --- save / load ---------------------------------------------------------- */

export function serialize() {
  return JSON.parse(
    JSON.stringify({
      objects: store.state.objects,
      selection: store.state.selection,
      frame: store.state.frame,
    })
  );
}

export function load(data) {
  if (!data || !Array.isArray(data.objects)) {
    throw new Error('That file does not look like a Light Blend project.');
  }
  store.state.objects = data.objects;
  store.state.selection = [];
  // Ids restart at n1 after a reload, so a restored or opened scene has to push
  // the counter past its own ids — otherwise the next new shape reuses one.
  allNodes(data.objects).forEach((node) => {
    const value = parseInt(String(node.id).slice(1), 36);
    if (Number.isFinite(value)) idSeq = Math.max(idSeq, value);
  });
  sync();
  store.emit('scene:change');
  store.emit('selection:change', { selection: [] });
}
