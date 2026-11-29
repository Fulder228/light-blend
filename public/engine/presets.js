/**
 * Motion presets: five ready-made keyframe patterns.
 *
 * A preset starts from the pose the shape has right now and fills the whole
 * timeline, so it works on anything, anywhere in the scene. It writes ordinary
 * keyframes, which means the result can be retimed, re-eased, played, animated
 * into a GIF and undone like anything the user keyframed by hand.
 */
import { store } from './store.js';
import { findEntry } from './scene.js';

const DEG = Math.PI / 180;

/** One keyframe: a pose, plus whatever the preset changes about it. */
const key = (frame, pose, easing, patch = {}) => ({
  frame,
  position: [...(patch.position ?? pose.position)],
  rotation: [...(patch.rotation ?? pose.rotation)],
  scale: [...(patch.scale ?? pose.scale)],
  easing,
});

const raised = (pose, up) => [pose.position[0], pose.position[1] + up, pose.position[2]];

/** Turn one axis of a pose by `degrees`; the other two stay as they are. */
const rotated = (pose, axis, degrees) =>
  pose.rotation.map((value, index) => (index === axis ? value + degrees * DEG : value));

/** Out to a changed pose at the halfway point, then back. Three keys. */
const swell = (change) => (pose, last) => [
  key(1, pose, 'easeInOut'),
  key(Math.max(2, Math.round(last / 2)), pose, 'easeInOut', change(pose)),
  key(last, pose, 'easeInOut'),
];

export const PRESETS = {
  spin: {
    label: 'Spin',
    note: 'One full turn at a steady speed.',
    build: (pose, last) => [
      key(1, pose, 'linear'),
      key(last, pose, 'linear', { rotation: rotated(pose, 1, 360) }),
    ],
  },
  pulse: {
    label: 'Pulse',
    note: 'Grows, then shrinks back.',
    build: swell((pose) => ({ scale: pose.scale.map((value) => value * 1.25) })),
  },
  jump: {
    label: 'Jump',
    note: 'Hops up and lands with a bounce.',
    build: (pose, last) => [
      key(1, pose, 'easeInOut'),
      key(Math.max(2, Math.round(last * 0.4)), pose, 'bounce', { position: raised(pose, 1.15) }),
      key(last, pose, 'linear'),
    ],
  },
  wobble: {
    label: 'Wobble',
    note: 'Rocks side to side, then settles.',
    build: (pose, last) => {
      const rock = [0, 12, -12, 6, 0];
      return rock.map((degrees, step) =>
        key(Math.max(1, Math.round((last * step) / (rock.length - 1))), pose, 'easeInOut', {
          rotation: rotated(pose, 2, degrees),
        })
      );
    },
  },
  float: {
    label: 'Float',
    note: 'Drifts up and down like a balloon.',
    build: swell((pose) => ({ position: raised(pose, 0.35) })),
  },
};

/**
 * Write a preset onto `ids`. Existing keys on those shapes are replaced, which
 * keeps the click predictable and is one undo step away from the old motion.
 */
export function applyPreset(name, ids = store.state.selection) {
  const preset = PRESETS[name];
  if (!preset || !ids.length) return 0;

  const last = store.state.frames;
  let written = 0;

  ids.forEach((id) => {
    const node = findEntry(id)?.node;
    if (!node) return;
    node.keys = preset.build(node, last);
    written += 1;
  });

  if (!written) return 0;

  store.state.frame = 1;
  store.state.selectedKeyFrame = null;
  store.emit('frame:change', { frame: 1 });
  store.emit('scene:change');
  store.emit('animation:change');
  return written;
}
