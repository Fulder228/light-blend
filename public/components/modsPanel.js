/**
 * Modifiers slice: reshape a shape, sculpt it, or copy it.
 *
 * Reshape sliders and sculpt dents both live on the node, so they undo, save and
 * export with the shape. Mirror and Circular copies make new shapes instead.
 */
import { store } from '../engine/store.js';
import { findEntry } from '../engine/scene.js';
import {
  MODIFIER_RANGES,
  applyModifierValue,
  circularCopies,
  mirror,
  resetPaint,
  resetSculpt,
  setBrushSize,
  setBrushStrength,
  setPaint,
  setPaintColour,
  setPaintSize,
  setSculpt,
  toggleSmooth,
} from './actions.js';
import { begin, end } from '../engine/history.js';
import { DENT_LIMIT } from '../engine/sculpt.js';
import { PAINT_LIMIT } from '../engine/paint.js';
import { SWATCHES } from '../engine/materials.js';
import { iconSvg } from './icons.js';

/* One entry per reshape slider: label, read-out and range live together. */
const SLIDERS = [
  { key: 'round', label: 'Round corners', format: (value) => `${Math.round(value * 100)}%` },
  {
    key: 'bend',
    label: 'Bend',
    hint: 'Bend the shape over like a branch',
    format: (value) => `${Math.round(value)}°`,
  },
  {
    key: 'twist',
    label: 'Twist',
    hint: 'Turn the top like wringing a cloth',
    format: (value) => `${Math.round(value)}°`,
  },
  {
    key: 'taper',
    label: 'Taper',
    hint: 'Narrow the top — drag left to widen it instead',
    format: (value) => `${Math.round(value)}%`,
  },
  {
    key: 'stretch',
    label: 'Stretch',
    hint: 'Pull the shape taller and thinner',
    format: (value) => `${Math.round(value)}%`,
  },
  {
    key: 'squash',
    label: 'Squash',
    hint: 'Press the shape shorter and wider',
    format: (value) => `${Math.round(value)}%`,
  },
  {
    key: 'wave',
    label: 'Wave',
    hint: 'Ripple the sides like a flag',
    format: (value) => `${Math.round(value)}%`,
  },
];

const EXTRAS = [
  { key: 'mirror', icon: 'mirror', label: 'Mirror', note: 'Adds a flipped copy across the middle.' },
  { key: 'circle', icon: 'circle', label: 'Circular copies', note: 'Spaces six copies around a ring.' },
];

export function mountModsPanel() {
  const panel = document.getElementById('mods');
  const body = document.getElementById('mods-body');
  if (!panel || !body) return;

  body.innerHTML = `
    <p class="mods__head">Reshape</p>
    <button type="button" class="mods__row" data-mods="smooth" aria-pressed="false">
      <span class="mods__icon">${iconSvg('smooth', 18)}</span>
      <span class="mods__text"><b>Smooth</b><small>Rounds hard edges and adds curve detail.</small></span>
      <span class="mods__state" data-mods-state="smooth">Off</span>
    </button>

    ${SLIDERS.map((slider) => {
      const { min, max, step } = MODIFIER_RANGES[slider.key];
      return `
    <div class="field">
      <div class="field__head">
        <span>${slider.label}</span>
        <span class="field__value" id="mods-${slider.key}-val">${slider.format(0)}</span>
      </div>
      <input class="range" id="mods-${slider.key}" type="range" min="${min}" max="${max}" step="${step}" value="0"
        aria-label="${slider.label}"${slider.hint ? ` title="${slider.hint}"` : ''} />
    </div>`;
    }).join('')}

    <p class="mods__head">Sculpt</p>
    <button type="button" class="mods__row" data-mods="sculpt" aria-pressed="false">
      <span class="mods__icon">${iconSvg('sculpt', 18)}</span>
      <span class="mods__text"><b>Sculpt mode</b><small>Drag across the shape to press dents into it. Shift-drag pulls out.</small></span>
      <span class="mods__state" data-mods-state="sculpt">Off</span>
    </button>

    <div class="field">
      <div class="field__head">
        <span>Brush size</span>
        <span class="field__value" id="mods-brush-size-val">0.55</span>
      </div>
      <input class="range" id="mods-brush-size" type="range" min="0.15" max="1.6" step="0.05" value="0.55"
        aria-label="Brush size" />
    </div>

    <div class="field">
      <div class="field__head">
        <span>Brush strength</span>
        <span class="field__value" id="mods-brush-strength-val">14%</span>
      </div>
      <input class="range" id="mods-brush-strength" type="range" min="0.02" max="0.4" step="0.01" value="0.14"
        aria-label="Brush strength" />
    </div>

    <button type="button" class="mods__row" data-mods="reset-sculpt">
      <span class="mods__icon">${iconSvg('undo', 18)}</span>
      <span class="mods__text"><b>Reset sculpt</b><small>Clears every dent on the selected shape.</small></span>
    </button>

    <p class="mods__head">Paint</p>
    <button type="button" class="mods__row" data-mods="paint" aria-pressed="false">
      <span class="mods__icon">${iconSvg('paint', 18)}</span>
      <span class="mods__text"><b>Paint mode</b><small>Drag colour onto the surface. Esc stops painting.</small></span>
      <span class="mods__state" data-mods-state="paint">Off</span>
    </button>

    <div class="field">
      <div class="field__head">
        <span>Paint colour</span>
        <span class="field__value" id="mods-paint-hex">${store.state.paintColor}</span>
      </div>
      <div class="swatches" role="group" aria-label="Paint colour">
        ${SWATCHES.map(
          (color) => `<button class="swatch" type="button" data-paint-colour="${color}"
            aria-pressed="false" aria-label="Paint ${color}" style="background:${color}"></button>`
        ).join('')}
      </div>
      <input class="colorwell mods__well" id="mods-paint-colour" type="color"
        value="${store.state.paintColor}" aria-label="Any paint colour" />
    </div>

    <div class="field">
      <div class="field__head">
        <span>Paint size</span>
        <span class="field__value" id="mods-paint-size-val">${Number(store.state.paintSize).toFixed(2)}</span>
      </div>
      <input class="range" id="mods-paint-size" type="range" min="0.15" max="1.6" step="0.05" value="${store.state.paintSize}"
        aria-label="Paint brush size" />
    </div>

    <button type="button" class="mods__row" data-mods="reset-paint">
      <span class="mods__icon">${iconSvg('undo', 18)}</span>
      <span class="mods__text"><b>Clear paint</b><small>Removes every painted dab on this shape.</small></span>
    </button>

    <p class="mods__head">Copies</p>
    ${EXTRAS.map(
      (row) => `
    <button type="button" class="mods__row" data-mods="${row.key}">
      <span class="mods__icon">${iconSvg(row.icon, 18)}</span>
      <span class="mods__text"><b>${row.label}</b><small>${row.note}</small></span>
    </button>`
    ).join('')}

    <p class="look__hint">
      Reshape sliders work live on the selected shape, and sculpt dents and paint dabs sit on
      its surface. Mirror and Circular copies add new shapes you can move on their own. Ctrl+Z
      undoes any of it — a whole brush stroke counts as one step.
    </p>
    <p class="mods__status" id="mods-status">Select a shape to use modifiers.</p>
  `;

  const smoothBtn = body.querySelector('[data-mods="smooth"]');
  const smoothState = body.querySelector('[data-mods-state="smooth"]');
  const sculptBtn = body.querySelector('[data-mods="sculpt"]');
  const sculptState = body.querySelector('[data-mods-state="sculpt"]');
  const resetBtn = body.querySelector('[data-mods="reset-sculpt"]');
  const paintBtn = body.querySelector('[data-mods="paint"]');
  const paintState = body.querySelector('[data-mods-state="paint"]');
  const paintReset = body.querySelector('[data-mods="reset-paint"]');
  const paintHex = body.querySelector('#mods-paint-hex');
  const paintSwatches = [...body.querySelectorAll('[data-paint-colour]')];
  const paintWell = body.querySelector('#mods-paint-colour');
  const paintSize = body.querySelector('#mods-paint-size');
  const paintSizeValue = body.querySelector('#mods-paint-size-val');
  const status = body.querySelector('#mods-status');

  const controls = SLIDERS.map((slider) => {
    const input = body.querySelector(`#mods-${slider.key}`);
    const value = body.querySelector(`#mods-${slider.key}-val`);

    /* A slider drag is one undo step, like every other gesture in the app. */
    input?.addEventListener('input', () => {
      begin();
      applyModifierValue(slider.key, input.value);
      if (value) value.textContent = slider.format(Number(input.value));
    });
    input?.addEventListener('change', () => end());

    return { slider, input, value };
  });

  /* Brush settings are a preference, not a change to the scene: no undo step. */
  const brushSize = body.querySelector('#mods-brush-size');
  const brushSizeValue = body.querySelector('#mods-brush-size-val');
  const brushStrength = body.querySelector('#mods-brush-strength');
  const brushStrengthValue = body.querySelector('#mods-brush-strength-val');

  brushSize.value = String(store.state.sculptSize);
  brushSizeValue.textContent = Number(store.state.sculptSize).toFixed(2);
  brushSize.addEventListener('input', () => {
    const value = setBrushSize(brushSize.value);
    brushSizeValue.textContent = value.toFixed(2);
  });

  brushStrength.value = String(store.state.sculptStrength);
  brushStrengthValue.textContent = `${Math.round(store.state.sculptStrength * 100)}%`;
  brushStrength.addEventListener('input', () => {
    const value = setBrushStrength(brushStrength.value);
    brushStrengthValue.textContent = `${Math.round(value * 100)}%`;
  });

  /* Paint settings are preferences too. */
  paintSwatches.forEach((button) => {
    button.addEventListener('click', () => setPaintColour(button.dataset.paintColour));
  });
  paintWell.value = store.state.paintColor;
  paintWell.addEventListener('input', () => setPaintColour(paintWell.value));

  paintSize.value = String(store.state.paintSize);
  paintSizeValue.textContent = Number(store.state.paintSize).toFixed(2);
  paintSize.addEventListener('input', () => {
    const value = setPaintSize(paintSize.value);
    paintSizeValue.textContent = value.toFixed(2);
  });

  const subject = () => findEntry(store.state.selection[0])?.node ?? null;

  const sync = () => {
    const selected = subject();
    const has = !!selected;
    // A group has no surface: smoothing, sculpting or reshaping it would be a lie.
    const canReshape = has && selected.type !== 'group';
    const smooth = canReshape && !!selected.smooth;
    const dents = canReshape ? selected.dents?.length || 0 : 0;
    const splats = canReshape ? selected.splats?.length || 0 : 0;

    if (smoothBtn) {
      smoothBtn.disabled = !canReshape;
      smoothBtn.setAttribute('aria-pressed', String(smooth));
    }
    if (smoothState) smoothState.textContent = smooth ? 'On' : 'Off';

    controls.forEach(({ slider, input, value }) => {
      const number = Number(selected?.[slider.key]) || 0;
      if (input) {
        input.disabled = !canReshape;
        if (document.activeElement !== input) input.value = String(number);
      }
      if (value) value.textContent = slider.format(number);
    });

    const sculptOn = store.state.sculptOn;
    sculptBtn.setAttribute('aria-pressed', String(sculptOn));
    sculptBtn.disabled = !canReshape;
    sculptState.textContent = sculptOn ? 'On' : 'Off';
    brushSize.disabled = !canReshape;
    brushStrength.disabled = !canReshape;
    resetBtn.disabled = dents === 0;

    const paintOn = store.state.paintOn;
    paintBtn.setAttribute('aria-pressed', String(paintOn));
    paintBtn.disabled = !canReshape;
    paintState.textContent = paintOn ? 'On' : 'Off';
    paintReset.disabled = splats === 0;
    paintSize.disabled = !canReshape;
    paintSwatches.forEach((button) => {
      const same = button.dataset.paintColour.toLowerCase() === store.state.paintColor.toLowerCase();
      button.setAttribute('aria-pressed', String(same));
    });
    if (document.activeElement !== paintWell) paintWell.value = store.state.paintColor;
    if (paintHex) paintHex.textContent = store.state.paintColor;

    if (status) {
      if (!has) status.textContent = 'Select a shape to use modifiers.';
      else if (!canReshape) {
        status.textContent = `${selected.name} is a group — Mirror and Circular copies work on the whole group. Select a shape inside it to reshape or sculpt it.`;
      } else if (paintOn) {
        status.textContent = splats >= PAINT_LIMIT
          ? `${selected.name} is full at ${PAINT_LIMIT} paint dabs — Clear paint starts it over. Esc stops painting.`
          : `Painting ${selected.name}: ${splats} of ${PAINT_LIMIT} dabs. Drag to colour the surface. Esc stops.`;
      } else if (sculptOn) {
        status.textContent = dents >= DENT_LIMIT
          ? `${selected.name} is full at ${DENT_LIMIT} dents — Reset sculpt starts it over. Esc stops sculpting.`
          : `Sculpting ${selected.name}: ${dents} of ${DENT_LIMIT} dents. Drag to press, Shift-drag to pull out. Esc stops.`;
      } else if (dents) {
        status.textContent = dents >= DENT_LIMIT
          ? `${selected.name} is at the ${DENT_LIMIT}-dent limit — Reset sculpt clears them so you can keep going.`
          : `${selected.name} has ${dents} of ${DENT_LIMIT} sculpt dents. Reset sculpt clears them.`;
      } else if (splats) {
        status.textContent = `${selected.name} carries ${splats} of ${PAINT_LIMIT} paint dabs. Clear paint removes them.`;
      } else if (selected.type !== 'cube') {
        status.textContent = `${selected.name}: Round corners only shapes a cube. The other sliders work on every shape.`;
      } else {
        status.textContent = `${selected.name} is ready to reshape.`;
      }
    }

    // These three have their own rules above.
    const own = ['smooth', 'sculpt', 'reset-sculpt', 'paint', 'reset-paint'];
    body.querySelectorAll('[data-mods]').forEach((button) => {
      if (!own.includes(button.dataset.mods)) button.disabled = !has;
    });
  };

  body.addEventListener('click', (event) => {
    const button = event.target.closest('[data-mods]');
    if (!button || button.disabled) return;
    const name = button.dataset.mods;
    if (name === 'smooth') toggleSmooth();
    else if (name === 'sculpt') setSculpt();
    else if (name === 'reset-sculpt') resetSculpt();
    else if (name === 'paint') setPaint();
    else if (name === 'reset-paint') resetPaint();
    else if (name === 'mirror') mirror();
    else if (name === 'circle') circularCopies();
  });

  store.on('selection:change', sync);
  store.on('scene:change', sync);
  store.on('sculpt:change', sync);
  store.on('paint:change', sync);
  store.on('mods:change', ({ open }) => {
    panel.dataset.open = String(open);
    panel.setAttribute('aria-hidden', String(!open));
    document.querySelectorAll('[data-action="toggle-mods"][aria-controls="mods"]').forEach((button) => {
      button.setAttribute('aria-expanded', String(open));
    });
    if (open) sync();
  });

  sync();
}
