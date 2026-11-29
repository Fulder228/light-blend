/**
 * Keyframe animation.
 *
 * A node stores whole-pose keys: [{ frame, position, rotation, scale, easing }].
 * The easing on a key shapes the segment that leaves it. Scrubbing samples
 * between keys, playback steps the clock at 24fps and loops, and keys can be
 * retimed, deleted or re-eased from the timeline.
 */
import { store } from './store.js';
import { allNodes, findEntry, object3d } from './scene.js';
import { ease } from './easing.js';

const FPS = 24;
let playing = false;
let raf = null;

export function initAnimation() {
  store.on('frame:change', ({ frame }) => applyFrame(frame));
  store.on('scene:change', () => pause());
  store.on('edit:begin', () => pause());
  applyFrame(store.state.frame);
}

export function hasKeys() {
  return allNodes().some((node) => (node.keys?.length ?? 0) > 0);
}

/** Store the current pose of every selected node at the current frame. */
export function addKeyframe() {
  const ids = store.state.selection;
  if (!ids.length) return 0;

  const frame = store.state.frame;
  const fallback = store.state.easing ?? 'linear';
  let count = 0;

  ids.forEach((id) => {
    const entry = findEntry(id);
    if (!entry) return;
    const node = entry.node;
    if (!Array.isArray(node.keys)) node.keys = [];

    const existing = node.keys.find((key) => key.frame === frame);
    const next = {
      frame,
      position: [...node.position],
      rotation: [...node.rotation],
      scale: [...node.scale],
      // editing a pose keeps the easing that key already had
      easing: existing?.easing ?? fallback,
    };

    if (existing) Object.assign(existing, next);
    else node.keys.push(next);
    node.keys.sort((a, b) => a.frame - b.frame);
    count += 1;
  });

  if (count) {
    store.state.selectedKeyFrame = frame;
    store.emit('scene:change');
    store.emit('animation:change');
  }
  return count;
}

export function keyframeCount(ids = store.state.selection) {
  return ids.reduce((total, id) => total + (findEntry(id)?.node.keys?.length ?? 0), 0);
}

/** Frames that hold a key on any selected node, de-duplicated and sorted. */
export function keyFramesOfSelection() {
  const frames = [];
  store.state.selection.forEach((id) => {
    (findEntry(id)?.node.keys ?? []).forEach((key) => frames.push(key.frame));
  });
  return [...new Set(frames)].sort((a, b) => a - b);
}

/** The keys of the selection that sit exactly on `frame`. */
export function keysAtFrame(frame) {
  const found = [];
  store.state.selection.forEach((id) => {
    const node = findEntry(id)?.node;
    const key = node?.keys?.find((entry) => entry.frame === frame);
    if (node && key) found.push({ node, key });
  });
  return found;
}

export function selectKeyframe(frame) {
  store.state.selectedKeyFrame = Number.isFinite(frame) ? frame : null;
  store.emit('animation:change');
}

/** The last frame that holds a key anywhere in the scene. */
export function lastKeyFrame() {
  let last = 0;
  allNodes().forEach((node) => {
    (node.keys ?? []).forEach((key) => {
      if (key.frame > last) last = key.frame;
    });
  });
  return last;
}

/** Retime the keys of the selection from one frame to another. */
export function moveKeyframe(from, to) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) return 0;

  let moved = 0;
  store.state.selection.forEach((id) => {
    const node = findEntry(id)?.node;
    if (!node?.keys?.length) return;
    // never drop one key on top of another
    if (node.keys.some((key) => key.frame === to)) return;
    const key = node.keys.find((entry) => entry.frame === from);
    if (!key) return;
    key.frame = to;
    node.keys.sort((a, b) => a.frame - b.frame);
    moved += 1;
  });

  if (moved) {
    store.state.selectedKeyFrame = to;
    applyFrame(store.state.frame);
    store.emit('animation:change');
  }
  return moved;
}

/** Remove the selection's keys at one frame. */
export function deleteKeyframe(frame) {
  let removed = 0;
  store.state.selection.forEach((id) => {
    const node = findEntry(id)?.node;
    if (!node?.keys?.length) return;
    const before = node.keys.length;
    node.keys = node.keys.filter((key) => key.frame !== frame);
    removed += before - node.keys.length;
  });

  if (removed) {
    if (store.state.selectedKeyFrame === frame) store.state.selectedKeyFrame = null;
    applyFrame(store.state.frame);
    store.emit('scene:change');
    store.emit('animation:change');
  }
  return removed;
}

export function setKeyframeEasing(frame, name) {
  const hits = keysAtFrame(frame);
  hits.forEach(({ key }) => {
    key.easing = name;
  });
  if (hits.length) {
    applyFrame(store.state.frame);
    store.emit('animation:change');
  }
  return hits.length;
}

function sampleKeys(node, frame) {
  const keys = node.keys;
  if (!keys || !keys.length) return null;
  if (frame <= keys[0].frame) return keys[0];
  if (frame >= keys[keys.length - 1].frame) return keys[keys.length - 1];

  let index = 0;
  while (index < keys.length - 1 && keys[index + 1].frame <= frame) index += 1;
  const a = keys[index];
  const b = keys[index + 1];
  const span = b.frame - a.frame || 1;
  const t = ease(a.easing, (frame - a.frame) / span);

  const mix = (from, to) => from.map((value, axis) => value + (to[axis] - value) * t);
  return {
    position: mix(a.position, b.position),
    rotation: mix(a.rotation, b.rotation),
    scale: mix(a.scale, b.scale),
  };
}

/** Push the sampled pose of every animated node into the model and the meshes. */
export function applyFrame(frame) {
  allNodes().forEach((node) => {
    const pose = sampleKeys(node, frame);
    if (!pose) return;

    node.position = [...pose.position];
    node.rotation = [...pose.rotation];
    node.scale = [...pose.scale];

    const object = object3d(node.id);
    if (object) {
      object.position.fromArray(node.position);
      object.rotation.set(node.rotation[0], node.rotation[1], node.rotation[2]);
      object.scale.fromArray(node.scale);
    }
  });
}

export function isPlaying() {
  return playing;
}

export function pause() {
  if (!playing) return;
  playing = false;
  if (raf) cancelAnimationFrame(raf);
  raf = null;
  store.emit('play:change', { playing: false });
}

export function togglePlayback() {
  if (playing) {
    pause();
    return false;
  }
  if (!hasKeys()) return false;

  playing = true;
  store.flag('play');
  store.emit('play:change', { playing: true });

  if (store.state.frame >= store.state.frames) store.state.frame = 1;

  let last = performance.now();
  const step = (now) => {
    if (!playing) return;
    const elapsed = now - last;
    const frames = Math.floor(elapsed / (1000 / FPS));
    if (frames > 0) {
      last += frames * (1000 / FPS);
      let next = store.state.frame + frames;
      if (next > store.state.frames) next = ((next - 1) % store.state.frames) + 1;
      store.state.frame = next;
      store.emit('frame:change', { frame: next });
    }
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return true;
}
