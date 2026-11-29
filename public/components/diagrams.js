/**
 * Original step illustrations. Small vector diagrams rather than GIFs:
 * crisp at any size, no extra assets, and they use the theme colours.
 * `.lime` marks the part of the picture the step is about.
 */
const ART = {
  'add-shape': `
    <svg viewBox="0 0 240 120" role="img" aria-label="Shape buttons in the left rail">
      <rect x="26" y="18" width="88" height="84" rx="0" stroke="currentColor" opacity=".35" fill="none" />
      <rect x="36" y="28" width="30" height="26" fill="none" stroke="currentColor" opacity=".5" />
      <rect x="74" y="28" width="30" height="26" fill="none" stroke="currentColor" opacity=".5" />
      <rect x="36" y="62" width="30" height="26" fill="none" stroke="currentColor" opacity=".5" />
      <rect class="lime" x="74" y="62" width="30" height="26" />
      <path d="M136 74 L178 74" stroke="currentColor" opacity=".5" />
      <path class="lime" d="M170 68 L182 74 L170 80 Z" />
      <rect x="188" y="44" width="34" height="34" fill="none" stroke="currentColor" />
      <path d="M188 44 L210 30 L232 44" fill="none" stroke="currentColor" opacity=".6" />
    </svg>`,

  orbit: `
    <svg viewBox="0 0 240 120" role="img" aria-label="Orbiting the camera around a cube">
      <rect x="98" y="44" width="44" height="44" fill="none" stroke="currentColor" />
      <path d="M98 44 L118 30 L142 30 L142 74 L118 88 L98 88 Z" fill="none" stroke="currentColor" opacity=".45" />
      <ellipse cx="120" cy="86" rx="82" ry="22" fill="none" stroke="currentColor" opacity=".4" stroke-dasharray="5 5" />
      <path class="lime" d="M196 78 L206 70 L206 84 Z" />
      <circle cx="120" cy="86" r="3" fill="currentColor" opacity=".5" />
      <path d="M52 34 h26 v18 h-26 z" fill="none" stroke="currentColor" opacity=".6" />
      <path d="M78 43 l10 -6" stroke="currentColor" opacity=".6" />
    </svg>`,

  select: `
    <svg viewBox="0 0 240 120" role="img" aria-label="Clicking a shape to select it">
      <rect x="74" y="30" width="60" height="60" fill="none" stroke="var(--lime)" />
      <rect x="66" y="22" width="76" height="76" fill="none" stroke="var(--lime)" stroke-dasharray="6 5" opacity=".6" />
      <circle cx="120" cy="60" r="3" fill="var(--lime)" />
      <path class="lime" d="M150 62 l26 12 -12 4 -6 12 z" />
      <path d="M176 74 l12 2" stroke="currentColor" opacity=".4" />
    </svg>`,

  'gizmo-move': `
    <svg viewBox="0 0 240 120" role="img" aria-label="Moving a shape with the gizmo arrows">
      <rect x="86" y="42" width="44" height="44" fill="none" stroke="currentColor" opacity=".5" />
      <path d="M108 64 h64" stroke="var(--lime)" stroke-width="2" />
      <path class="lime" d="M172 57 L184 64 L172 71 Z" />
      <path d="M108 64 v-34" stroke="currentColor" opacity=".45" />
      <path d="M108 64 l-30 18" stroke="currentColor" opacity=".45" />
      <rect x="180" y="40" width="44" height="44" fill="none" stroke="var(--lime)" stroke-dasharray="5 4" />
      <circle cx="108" cy="64" r="3" fill="currentColor" opacity=".6" />
    </svg>`,

  'gizmo-scale': `
    <svg viewBox="0 0 240 120" role="img" aria-label="Scaling a shape with a corner handle">
      <rect x="60" y="30" width="70" height="66" fill="none" stroke="currentColor" opacity=".45" stroke-dasharray="5 4" />
      <rect x="60" y="30" width="70" height="66" fill="none" stroke="currentColor" opacity=".2" />
      <path class="lime" d="M130 96 L176 24" stroke-width="2" />
      <rect class="lime" x="168" y="18" width="14" height="14" />
      <rect class="lime" x="56" y="90" width="10" height="10" />
      <path d="M140 60 h26" stroke="currentColor" opacity=".35" stroke-dasharray="3 4" />
    </svg>`,

  swatches: `
    <svg viewBox="0 0 240 120" role="img" aria-label="Colour swatches with one selected">
      <rect x="34" y="46" width="26" height="26" fill="none" stroke="currentColor" opacity=".5" />
      <rect class="lime" x="68" y="46" width="26" height="26" />
      <path d="M74 58 l5 6 10 -12" stroke="var(--on-accent, #14171b)" stroke-width="2" fill="none" />
      <rect x="102" y="46" width="26" height="26" fill="none" stroke="currentColor" opacity=".5" />
      <rect x="136" y="46" width="26" height="26" fill="none" stroke="currentColor" opacity=".5" />
      <rect x="170" y="46" width="26" height="26" fill="none" stroke="currentColor" opacity=".5" />
      <rect x="34" y="80" width="162" height="10" fill="none" stroke="currentColor" opacity=".25" />
    </svg>`,

  slider: `
    <svg viewBox="0 0 240 120" role="img" aria-label="A slider being pulled">
      <path d="M36 62 h168" stroke="currentColor" opacity=".35" />
      <path class="lime" d="M36 62 h110" stroke-width="2" />
      <rect class="lime" x="142" y="52" width="16" height="20" />
      <path d="M150 40 v-10" stroke="currentColor" opacity=".4" />
      <path class="lime" d="M150 34 l-7 8 h14 z" />
      <path d="M36 88 h168" stroke="currentColor" opacity=".12" />
    </svg>`,

  metal: `
    <svg viewBox="0 0 240 120" role="img" aria-label="A metal sphere reflecting a light">
      <circle cx="104" cy="62" r="36" fill="none" stroke="currentColor" />
      <path d="M84 40 a30 30 0 0 1 22 -8" stroke="var(--lime)" stroke-width="3" fill="none" />
      <path d="M118 88 a30 30 0 0 1 -22 0" stroke="currentColor" opacity=".3" fill="none" />
      <circle cx="176" cy="34" r="12" fill="none" stroke="currentColor" opacity=".5" />
      <path d="M176 16 v-6 M176 58 v-6 M158 34 h-6 M200 34 h-6" stroke="currentColor" opacity=".35" />
    </svg>`,

  light: `
    <svg viewBox="0 0 240 120" role="img" aria-label="A light casting a shadow">
      <circle cx="72" cy="34" r="13" fill="none" stroke="var(--lime)" />
      <path d="M72 12 v-6 M72 62 v-6 M50 34 h-6 M100 34 h-6 M56 18 l-5 -5 M93 55 l-5 -5" stroke="var(--lime)" opacity=".6" />
      <rect x="112" y="46" width="34" height="34" fill="none" stroke="currentColor" />
      <path d="M150 80 L196 92 H158 Z" fill="currentColor" opacity=".18" />
      <path d="M40 92 h164" stroke="currentColor" opacity=".2" />
    </svg>`,

  keyframe: `
    <svg viewBox="0 0 240 120" role="img" aria-label="Keyframes on a timeline">
      <path d="M36 66 h168" stroke="currentColor" opacity=".3" />
      <path d="M60 30 v52 M110 30 v52 M160 30 v52 M204 30 v52" stroke="currentColor" opacity=".12" />
      <path class="lime" d="M60 58 l9 9 -9 9 -9 -9 z" />
      <path class="lime" d="M110 46 l9 9 -9 9 -9 -9 z" />
      <path class="lime" d="M160 58 l9 9 -9 9 -9 -9 z" />
      <path d="M124 24 v64" stroke="var(--lime)" stroke-width="1.5" />
      <path class="lime" d="M124 24 l-5 7 h10 z" />
      <path d="M42 88 h156" stroke="currentColor" opacity=".2" />
    </svg>`,

  play: `
    <svg viewBox="0 0 240 120" role="img" aria-label="Playing the animation">
      <circle cx="120" cy="60" r="34" fill="none" stroke="currentColor" opacity=".4" />
      <path class="lime" d="M110 42 L142 60 L110 78 Z" />
      <path d="M46 60 h-16 M210 60 h-16" stroke="currentColor" opacity=".35" />
      <circle cx="60" cy="94" r="4" fill="currentColor" opacity=".25" />
      <circle cx="90" cy="94" r="4" fill="currentColor" opacity=".35" />
      <circle class="lime" cx="120" cy="94" r="4" />
      <circle cx="150" cy="94" r="4" fill="currentColor" opacity=".35" />
      <circle cx="180" cy="94" r="4" fill="currentColor" opacity=".25" />
    </svg>`,

  frame: `
    <svg viewBox="0 0 240 120" role="img" aria-label="Framing a shape in the viewport">
      <rect x="66" y="30" width="108" height="66" fill="none" stroke="currentColor" opacity=".18" />
      <path class="lime" d="M66 46 V30 h16 M158 30 h16 v16 M174 80 v16 h-16 M82 96 H66 V80" stroke-width="2" fill="none" />
      <rect x="106" y="48" width="28" height="28" fill="none" stroke="currentColor" />
    </svg>`,

  export: `
    <svg viewBox="0 0 240 120" role="img" aria-label="Exporting a still image">
      <rect x="86" y="20" width="68" height="46" fill="none" stroke="currentColor" opacity=".5" />
      <path d="M86 20 L100 8 H168 L154 20" fill="none" stroke="currentColor" opacity=".3" />
      <path class="lime" d="M120 74 v26" stroke-width="2" />
      <path class="lime" d="M110 92 L120 104 L130 92 Z" />
      <path d="M96 104 h48" stroke="currentColor" opacity=".3" />
      <path d="M74 56 h-16 M182 56 h16" stroke="currentColor" opacity=".2" />
    </svg>`,

  save: `
    <svg viewBox="0 0 240 120" role="img" aria-label="A saved project document">
      <path d="M82 16 h58 l18 18 v70 H82 Z" fill="none" stroke="currentColor" />
      <path d="M140 16 v18 h18" fill="none" stroke="currentColor" opacity=".5" />
      <path d="M98 52 h44 M98 66 h44 M98 80 h28" stroke="currentColor" opacity=".35" />
      <path class="lime" d="M112 36 l6 6 12 -14" stroke-width="2" fill="none" />
    </svg>`,

  group: `
    <svg viewBox="0 0 240 120" role="img" aria-label="Grouping shapes into one unit">
      <rect x="58" y="24" width="124" height="72" fill="none" stroke="var(--lime)" stroke-dasharray="7 6" />
      <rect x="78" y="42" width="34" height="34" fill="none" stroke="currentColor" />
      <circle cx="150" cy="58" r="17" fill="none" stroke="currentColor" />
      <path d="M58 24 v-8 M182 24 v-8" stroke="currentColor" opacity=".3" />
      <path class="lime" d="M120 58 h-0.2" stroke-width="4" />
    </svg>`,

  character: `
    <svg viewBox="0 0 240 120" role="img" aria-label="A robot built from simple shapes">
      <rect x="104" y="18" width="34" height="30" fill="none" stroke="currentColor" />
      <circle class="lime" cx="114" cy="30" r="3" />
      <circle class="lime" cx="128" cy="30" r="3" />
      <path d="M102 52 h38" stroke="currentColor" opacity=".25" />
      <rect x="110" y="54" width="22" height="30" fill="none" stroke="currentColor" opacity=".8" />
      <path d="M110 84 v12 M132 84 v12" stroke="currentColor" opacity=".5" />
      <path d="M96 58 h-10 M154 58 h10" stroke="currentColor" opacity=".5" />
      <path d="M60 100 h120" stroke="currentColor" opacity=".15" />
    </svg>`,

  duplicate: `
    <svg viewBox="0 0 240 120" role="img" aria-label="Duplicating a shape">
      <rect x="70" y="34" width="44" height="44" fill="none" stroke="currentColor" opacity=".5" />
      <rect class="lime" x="112" y="52" width="44" height="44" fill="none" stroke-width="2" />
      <path class="lime" d="M124 40 h14 M131 33 v14" />
      <path d="M96 96 h60" stroke="currentColor" opacity=".2" stroke-dasharray="4 5" />
    </svg>`,

  solid: `
    <svg viewBox="0 0 240 120" role="img" aria-label="A solid, opaque shape">
      <rect x="92" y="34" width="56" height="56" fill="currentColor" opacity=".85" />
      <path d="M92 34 L108 20 h56 l-16 14" fill="none" stroke="currentColor" opacity=".5" />
      <path d="M40 62 h34 M166 62 h34" stroke="currentColor" opacity=".2" />
    </svg>`,
};

export function diagram(name) {
  return ART[name] || ART['add-shape'];
}
