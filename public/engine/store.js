/**
 * Central state container.
 *
 * The scene model lives here as a tree of plain nodes so it can be
 * snapshotted for undo, saved as JSON, and re-synced into Three.js.
 * Nothing reads Three.js objects directly except the engine modules.
 */
const listeners = new Map();

export const DEFAULT_LIGHTING = { key: 2.3, fill: 0.55, softness: 0.35 };

export const store = {
  state: {
    /** root nodes: { id, type, name, origin, color, metalness, roughness,
     *  opacity, position:[x,y,z], rotation:[x,y,z] (radians), scale:[x,y,z],
     *  visible:bool, keys:[], children:[] } */
    objects: [],
    selection: [],
    tool: 'move', // 'move' | 'rotate' | 'scale'
    /* sculpt brush: mode, radius in shape units, push strength */
    sculptOn: false,
    sculptSize: 0.55,
    sculptStrength: 0.14,
    /* paint brush: mode, radius in shape units, colour laid down */
    paintOn: false,
    paintSize: 0.3,
    paintColor: '#8fdcc4',
    snap: false, // inspector numbers round to the grid
    theme: 'dark',
    frame: 1,
    frames: 120,
    lookOpen: false,
    lightOpen: false,
    modsOpen: false,
    startersOpen: false,
    libraryOpen: false,
    outlinerOpen: false,
    touchedMaterial: false,

    /* animation editing */
    easing: 'linear',
    selectedKeyFrame: null,
    hasMoved: false,

    /* scene light rig, tuned by the Lighting lesson */
    lighting: { ...DEFAULT_LIGHTING },

    /* lessons */
    mode: 'guided', // 'guided' | 'free'
    activeLesson: null,
    progress: { completed: [], lessons: {} },
    /** small "this happened once" flags used by lesson checks */
    signals: {},
  },

  on(event, handler) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(handler);
    return () => this.off(event, handler);
  },

  off(event, handler) {
    listeners.get(event)?.delete(handler);
  },

  emit(event, detail) {
    listeners.get(event)?.forEach((fn) => fn(detail));
  },

  get(event) {
    return listeners.get(event) ?? new Set();
  },

  set(patch, event = 'state') {
    Object.assign(this.state, patch);
    this.emit(event, patch);
  },

  /** Raise a one-shot signal, e.g. "a PNG was exported". */
  flag(name) {
    if (this.state.signals[name]) return;
    this.state.signals[name] = true;
    this.emit('signal:change', { name });
  },
};
