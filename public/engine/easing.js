/**
 * Easing curves for keyframe segments.
 *
 * A keyframe's easing shapes the motion that leaves it and arrives at the next
 * key. Four plain-language choices, all computed here so the timeline, the
 * sampler and the GIF exporter agree.
 */

function easeOutBounce(t) {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) {
    const u = t - 1.5 / d1;
    return n1 * u * u + 0.75;
  }
  if (t < 2.5 / d1) {
    const u = t - 2.25 / d1;
    return n1 * u * u + 0.9375;
  }
  const u = t - 2.625 / d1;
  return n1 * u * u + 0.984375;
}

/* 1 - e^-7t cos(11t) overshoots, then settles; normalise so t=1 lands exactly. */
const springRaw = (t) => 1 - Math.exp(-7 * t) * Math.cos(11 * t);
const springEnd = springRaw(1);

export const EASINGS = {
  linear: {
    label: 'Linear',
    note: 'Same speed the whole way.',
    fn: (t) => t,
  },
  easeInOut: {
    label: 'Ease in-out',
    note: 'Starts slow, speeds up, settles.',
    fn: (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2),
  },
  spring: {
    label: 'Spring',
    note: 'Overshoots the pose, then springs back.',
    fn: (t) => springRaw(t) / springEnd,
  },
  bounce: {
    label: 'Bounce',
    note: 'Lands with a small bounce.',
    fn: easeOutBounce,
  },
};

export const EASING_ORDER = ['linear', 'easeInOut', 'spring', 'bounce'];

/** Evaluate a named curve at 0..1. Unknown names fall back to linear. */
export function ease(name, t) {
  const curve = EASINGS[name] ?? EASINGS.linear;
  return curve.fn(Math.min(1, Math.max(0, t)));
}

export function easingLabel(name) {
  return (EASINGS[name] ?? EASINGS.linear).label;
}
