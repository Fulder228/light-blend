/** Inspector slice: exact numbers, colour, material presets and textures. */
import { store } from '../engine/store.js';
import { SWATCHES, MATERIAL_PRESETS, matchingPreset } from '../engine/materials.js';
import { TEXTURE_KINDS, textureSwatch, imageFileToDataUrl } from '../engine/textures.js';
import { nodeById, updateNodes, renameNode, setTransform } from '../engine/scene.js';
import { begin, end, record } from '../engine/history.js';
import { toast } from './toast.js';

let key = null;
/** True while a number is being written, so the edit does not reformat its own field mid-typing. */
let writing = false;

const AXES = ['X', 'Y', 'Z'];
const TO_DEGREES = 180 / Math.PI;

/**
 * One row of typed numbers. `step` is a small nudge, `grid` is the amount a
 * grid step snaps to: half a floor square, a 15 degree turn, a tenth of size.
 */
const ROWS = [
  { key: 'position', label: 'Position', step: 0.1, grid: 0.5, decimals: 2 },
  { key: 'rotation', label: 'Rotation', step: 1, grid: 15, decimals: 1 },
  { key: 'scale', label: 'Scale', step: 0.05, grid: 0.1, decimals: 2, min: 0.01 },
];

function primaryNode() {
  return nodeById(store.state.selection[0]);
}

function escapeAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Rotation is stored in radians so the viewport can use it; people type degrees. */
const shown = (row, value) => (row.key === 'rotation' ? value * TO_DEGREES : value);
const stored = (row, value) => (row.key === 'rotation' ? value / TO_DEGREES : value);
const format = (row, value) => (Math.abs(value) < 1e-9 ? 0 : value).toFixed(row.decimals);

/* --- colour helpers: the hue slider keeps the colour's strength ----------- */

function hexToHsl(hex) {
  const value = String(hex).replace('#', '');
  const full = value.length === 3 ? value.split('').map((part) => part + part).join('') : value;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s, l };
}

function hslToHex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const sector = Math.floor(((h % 360) + 360) % 360 / 60);
  const rgb = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ][sector];
  return `#${rgb
    .map((channel) =>
      Math.round((channel + m) * 255)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;
}

/** A grey has no hue; the slider lifts it to a visible colour instead. */
function colourAtHue(hex, hue) {
  const { s, l } = hexToHsl(hex);
  return hslToHex(hue, Math.max(0.45, s), Math.min(0.82, Math.max(0.32, l)));
}

function placement(node) {
  return `
    <div class="numbers">
      <div class="field__head">
        <span>Placement</span>
        <button class="numbers__snap" type="button" data-snap aria-pressed="${store.state.snap}"
          title="Round typed values, arrow nudges and gizmo drags to the grid">Grid snap</button>
      </div>
      ${ROWS.map(
        (row) => `
        <div class="numbers__row" role="group" aria-label="${row.label}">
          <span class="numbers__label" aria-hidden="true">${row.label}</span>
          ${AXES.map((axis, index) => {
            const value = shown(row, node[row.key]?.[index] ?? 0);
            return `
            <label class="numbers__cell">
              <span class="numbers__axis" aria-hidden="true">${axis}</span>
              <input class="numbers__input" type="text" inputmode="decimal" autocomplete="off"
                data-number="${row.key}" data-axis="${index}"
                aria-label="${row.label} ${axis}" value="${format(row, value)}" />
            </label>`;
          }).join('')}
        </div>`
      ).join('')}
      <p class="numbers__hint">Type a value, or press ↑ ↓ in a field to nudge it.</p>
    </div>`;
}

/** Ten complete looks, one click each. */
function materialSection() {
  return `
    <div class="field">
      <div class="field__head"><span>Material</span><span class="field__value" id="mat-name">Custom</span></div>
      <div class="mat-grid" role="group" aria-label="Material presets">
        ${MATERIAL_PRESETS.map(
          (preset) => `
          <button class="mat" type="button" data-material="${preset.id}" aria-pressed="false"
            title="${preset.label}: one click for the whole look">
            <span class="mat__chip" style="background:${preset.color}" aria-hidden="true"></span>
            <span class="mat__label">${preset.label}</span>
          </button>`
        ).join('')}
      </div>
    </div>`;
}

/** Built-in patterns, an upload button, and the controls for the active one. */
function textureSection(node) {
  const kind = node.texture || 'none';
  const active = kind !== 'none';
  const scale = node.texScale ?? 1;
  const rotation = node.texRotation ?? 0;
  const repeatX = node.texRepeatX ?? 1;
  const repeatY = node.texRepeatY ?? 1;

  return `
    <div class="field">
      <div class="field__head">
        <span>Texture</span>
        <span class="field__value" id="tex-name">${active ? 'On' : 'None'}</span>
      </div>
      <div class="tex-grid" role="group" aria-label="Built-in textures">
        <button class="tex tex--none" type="button" data-texture="none"
          aria-pressed="${!active}" aria-label="No texture">None</button>
        ${TEXTURE_KINDS.map(
          (item) => `
          <button class="tex" type="button" data-texture="${item.id}"
            aria-pressed="${kind === item.id}" aria-label="${item.label} texture"
            style="background-image:url('${textureSwatch(item.id)}')">
            <span>${item.label}</span>
          </button>`
        ).join('')}
      </div>
      <button class="btn btn--sm tex-upload" type="button" data-texture-upload
        aria-pressed="${kind === 'image'}">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
          stroke-width="1.7" aria-hidden="true">
          <path d="M12 16V4M8 8l4-4 4 4M4 15v4h16v-4" />
        </svg>
        Upload your own image
      </button>
      <input class="sr-only" id="tex-file" type="file" accept="image/*" aria-label="Upload a texture image" />
    </div>

    ${
      active
        ? `
    <div class="field">
      <div class="field__head"><span>Texture scale</span><span class="field__value" id="tex-scale-val">${Number(scale).toFixed(2)}</span></div>
      <input class="range" id="tex-scale" type="range" min="0.25" max="4" step="0.05" value="${scale}" aria-label="Texture scale" />
    </div>
    <div class="field">
      <div class="field__head"><span>Texture rotation</span><span class="field__value" id="tex-rot-val">${Math.round(rotation)}°</span></div>
      <input class="range" id="tex-rot" type="range" min="0" max="360" step="1" value="${rotation}" aria-label="Texture rotation in degrees" />
    </div>
    <div class="field">
      <div class="field__head"><span>Repeat across</span><span class="field__value" id="tex-rx-val">${repeatX}×</span></div>
      <input class="range" id="tex-rx" type="range" min="1" max="8" step="1" value="${repeatX}" aria-label="Repeat texture across" />
    </div>
    <div class="field">
      <div class="field__head"><span>Repeat up</span><span class="field__value" id="tex-ry-val">${repeatY}×</span></div>
      <input class="range" id="tex-ry" type="range" min="1" max="8" step="1" value="${repeatY}" aria-label="Repeat texture up the shape" />
    </div>`
        : ''
    }`;
}

function markup(ids, node) {
  if (!ids.length || !node) {
    return `<p class="look__empty">Select a shape in the viewport, then colour it here. Nothing is selected yet.</p>`;
  }

  const multi = ids.length > 1;
  const color = (node.color || '#c9d1d9').toLowerCase();
  const metal = node.metalness ?? 0.1;
  const rough = node.roughness ?? 0.45;
  const seeThrough = Math.round((1 - (node.opacity ?? 1)) * 100);
  const glow = node.glow ?? 0;

  // Exact numbers only make sense for one shape at a time: a position means
  // nothing when two shapes are selected.
  const head = multi
    ? `<p class="look__empty" style="padding: 0 0 4px">${ids.length} shapes selected — colour, material and texture apply to all of them. Select one shape to type exact numbers.</p>`
    : `<label class="field" style="margin-top: 4px">
        <span class="field__head"><span>Shape name</span></span>
        <input class="text-input" id="node-name" type="text" value="${escapeAttr(node.name)}" aria-label="Shape name" />
      </label>
      ${placement(node)}`;

  if (node.type === 'group') {
    return `${head}
      <p class="look__empty">This is a group of ${(node.children || []).length} shapes. Select a shape inside it to change its material, or move the whole group with the gizmo.</p>`;
  }

  return `${head}
    ${materialSection()}

    <div class="field">
      <div class="field__head"><span>Colour</span><span class="field__value" id="color-hex">${color.toUpperCase()}</span></div>
      <div class="swatches" role="group" aria-label="Colour swatches">
        ${SWATCHES.map(
          (swatch) => `<button class="swatch" type="button" data-color="${swatch}"
            style="background:${swatch}" aria-label="Colour ${swatch}"
            aria-pressed="${swatch.toLowerCase() === color}"></button>`
        ).join('')}
      </div>
      <input class="colorwell" id="color-input" type="color" value="${color}" aria-label="Pick any colour" />
    </div>

    <div class="field">
      <div class="field__head"><span>Colour slider</span><span class="field__value" id="hue-val">${Math.round(hexToHsl(color).h)}°</span></div>
      <input class="range" id="hue" type="range" min="0" max="360" step="1" value="${Math.round(hexToHsl(color).h)}" aria-label="Colour hue" />
    </div>

    <div class="field">
      <div class="field__head"><span>Metal</span><span class="field__value" id="metal-val">${metal.toFixed(2)}</span></div>
      <input class="range" id="metal" type="range" min="0" max="1" step="0.01" value="${metal}" aria-label="Metal amount" />
    </div>

    <div class="field">
      <div class="field__head"><span>Matte</span><span class="field__value" id="rough-val">${rough.toFixed(2)}</span></div>
      <input class="range" id="rough" type="range" min="0" max="1" step="0.01" value="${rough}" aria-label="Matte amount" />
    </div>

    <div class="field">
      <div class="field__head"><span>See-through</span><span class="field__value" id="alpha-val">${seeThrough}%</span></div>
      <input class="range" id="alpha" type="range" min="0" max="85" step="1" value="${seeThrough}" aria-label="See-through amount" />
    </div>

    <div class="field">
      <div class="field__head"><span>Glow</span><span class="field__value" id="glow-val">${Number(glow).toFixed(2)}</span></div>
      <input class="range" id="glow" type="range" min="0" max="1" step="0.01" value="${glow}" aria-label="Glow amount" />
    </div>

    ${textureSection(node)}

    <p class="look__hint">
      Metal reflects the room, matte scatters the light, see-through lets the grid show and
      glow keeps the shape bright in the dark. A texture multiplies the colour, so a grey
      pattern picks up whatever colour you choose.
    </p>`;
}

export function mountInspector() {
  const panel = document.getElementById('look');
  const body = document.getElementById('look-body');

  function refreshValues() {
    // A write is about to set its own field, so it must not be reformatted under the caret.
    if (writing) return;
    const node = primaryNode();
    if (!node) return;

    ROWS.forEach((row) => {
      body.querySelectorAll(`[data-number="${row.key}"]`).forEach((input) => {
        const axis = Number(input.dataset.axis);
        input.value = format(row, shown(row, node[row.key]?.[axis] ?? 0));
      });
    });

    const snap = body.querySelector('[data-snap]');
    if (snap) snap.setAttribute('aria-pressed', String(store.state.snap));

    const color = (node.color || '#c9d1d9').toLowerCase();
    const hex = body.querySelector('#color-hex');
    if (hex) hex.textContent = color.toUpperCase();

    const colorInput = body.querySelector('#color-input');
    if (colorInput && document.activeElement !== colorInput) colorInput.value = color;

    body.querySelectorAll('[data-color]').forEach((swatch) => {
      swatch.setAttribute('aria-pressed', String(swatch.dataset.color.toLowerCase() === color));
    });

    const hue = body.querySelector('#hue');
    if (hue) {
      const hueValue = Math.round(hexToHsl(color).h);
      hue.value = String(hueValue);
      const label = body.querySelector('#hue-val');
      if (label) label.textContent = `${hueValue}°`;
    }

    const preset = matchingPreset(node);
    body.querySelectorAll('[data-material]').forEach((button) => {
      button.setAttribute('aria-pressed', String(preset?.id === button.dataset.material));
    });
    const matName = body.querySelector('#mat-name');
    if (matName) matName.textContent = preset ? preset.label : 'Custom';

    const metal = body.querySelector('#metal');
    if (metal) {
      metal.value = String(node.metalness ?? 0.1);
      body.querySelector('#metal-val').textContent = Number(node.metalness ?? 0.1).toFixed(2);
    }

    const rough = body.querySelector('#rough');
    if (rough) {
      rough.value = String(node.roughness ?? 0.45);
      body.querySelector('#rough-val').textContent = Number(node.roughness ?? 0.45).toFixed(2);
    }

    const alpha = body.querySelector('#alpha');
    if (alpha) {
      const value = Math.round((1 - (node.opacity ?? 1)) * 100);
      alpha.value = String(value);
      body.querySelector('#alpha-val').textContent = `${value}%`;
    }

    const glow = body.querySelector('#glow');
    if (glow) {
      glow.value = String(node.glow ?? 0);
      body.querySelector('#glow-val').textContent = Number(node.glow ?? 0).toFixed(2);
    }

    // Texture chips and sliders only exist while one is applied.
    const kind = node.texture || 'none';
    body.querySelectorAll('[data-texture]').forEach((chip) => {
      chip.setAttribute('aria-pressed', String(chip.dataset.texture === kind));
    });
    const upload = body.querySelector('[data-texture-upload]');
    if (upload) upload.setAttribute('aria-pressed', String(kind === 'image'));
    const texName = body.querySelector('#tex-name');
    if (texName) {
      const label =
        kind === 'image'
          ? node.texName || 'Your image'
          : TEXTURE_KINDS.find((entry) => entry.id === kind)?.label || 'None';
      texName.textContent = label;
    }

    const textureSliders = [
      ['#tex-scale', node.texScale ?? 1, '#tex-scale-val', (value) => Number(value).toFixed(2)],
      ['#tex-rot', node.texRotation ?? 0, '#tex-rot-val', (value) => `${Math.round(value)}°`],
      ['#tex-rx', node.texRepeatX ?? 1, '#tex-rx-val', (value) => `${Math.round(value)}×`],
      ['#tex-ry', node.texRepeatY ?? 1, '#tex-ry-val', (value) => `${Math.round(value)}×`],
    ];
    textureSliders.forEach(([selector, value, valueSelector, render]) => {
      const input = body.querySelector(selector);
      if (!input) return;
      input.value = String(value);
      const out = body.querySelector(valueSelector);
      if (out) out.textContent = render(value);
    });
  }

  /** Write one axis into the model, optionally snapped and clamped. */
  function writeNumber(row, axis, value, snap) {
    const node = primaryNode();
    if (!node) return;
    let next = snap ? Math.round(value / row.grid) * row.grid : value;
    if (row.min !== undefined) next = Math.max(row.min, next);
    const vector = [...(node[row.key] ?? [0, 0, 0])];
    vector[axis] = stored(row, Number(next.toFixed(4)));
    writing = true;
    setTransform(node.id, { [row.key]: vector });
    writing = false;
  }

  function apply(patch, ids, discrete = false) {
    if (discrete) record(() => updateNodes(ids, patch));
    else {
      begin();
      updateNodes(ids, patch);
    }
    refreshValues();
  }

  const parse = (text) => Number(String(text).replace(',', '.').trim());

  function wire(ids) {
    body.querySelectorAll('[data-number]').forEach((input) => {
      const row = ROWS.find((entry) => entry.key === input.dataset.number);
      const axis = Number(input.dataset.axis);
      const current = () => {
        const node = primaryNode();
        return node ? shown(row, node[row.key]?.[axis] ?? 0) : 0;
      };

      // Arrow keys nudge and land as one undo step each.
      input.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        end();
        const step = store.state.snap ? row.grid : row.step;
        const value = current() + (event.key === 'ArrowUp' ? step : -step);
        record(() => writeNumber(row, axis, value, store.state.snap));
        input.value = format(row, current());
      });

      // Typing previews live; the whole edit collapses into one undo step.
      input.addEventListener('input', () => {
        const value = parse(input.value);
        if (!Number.isFinite(value)) return;
        begin();
        writeNumber(row, axis, value, false);
      });

      // Enter, Tab or a click elsewhere settles the field: snap it and close the step.
      input.addEventListener('change', () => {
        const value = parse(input.value);
        if (Number.isFinite(value)) writeNumber(row, axis, value, store.state.snap);
        input.value = format(row, current());
        end();
      });
    });

    const snap = body.querySelector('[data-snap]');
    if (snap) {
      snap.addEventListener('click', () => {
        store.state.snap = !store.state.snap;
        snap.setAttribute('aria-pressed', String(store.state.snap));
        store.emit('snap:change');
      });
    }

    body.querySelectorAll('[data-color]').forEach((button) => {
      button.addEventListener('click', () => apply({ color: button.dataset.color }, ids, true));
    });

    const colorInput = body.querySelector('#color-input');
    if (colorInput) {
      colorInput.addEventListener('input', () => apply({ color: colorInput.value }, ids));
      colorInput.addEventListener('change', () => end());
    }

    const hueSlider = body.querySelector('#hue');
    if (hueSlider) {
      hueSlider.addEventListener('input', () => {
        const node = primaryNode();
        if (!node) return;
        apply({ color: colourAtHue(node.color || '#c9d1d9', Number(hueSlider.value)) }, ids);
        const label = body.querySelector('#hue-val');
        if (label) label.textContent = `${Math.round(Number(hueSlider.value))}°`;
      });
      hueSlider.addEventListener('change', () => end());
    }

    const sliders = [
      ['#metal', (value) => ({ metalness: Number(value) })],
      ['#rough', (value) => ({ roughness: Number(value) })],
      ['#alpha', (value) => ({ opacity: 1 - Number(value) / 100 })],
      ['#glow', (value) => ({ glow: Number(value) })],
      ['#tex-scale', (value) => ({ texScale: Number(value) })],
      ['#tex-rot', (value) => ({ texRotation: Number(value) })],
      ['#tex-rx', (value) => ({ texRepeatX: Number(value) })],
      ['#tex-ry', (value) => ({ texRepeatY: Number(value) })],
    ];
    sliders.forEach(([selector, toPatch]) => {
      const input = body.querySelector(selector);
      if (!input) return;
      input.addEventListener('input', () => apply(toPatch(input.value), ids));
      input.addEventListener('change', () => end());
    });

    // A material preset is one undo step: colour, surface, glow and texture.
    body.querySelectorAll('[data-material]').forEach((button) => {
      button.addEventListener('click', () => {
        const preset = MATERIAL_PRESETS.find((entry) => entry.id === button.dataset.material);
        if (!preset) return;
        record(() =>
          updateNodes(ids, {
            color: preset.color,
            metalness: preset.metalness,
            roughness: preset.roughness,
            opacity: preset.opacity,
            glow: preset.glow,
            texture: preset.texture,
            texScale: 1,
            texRotation: 0,
            texRepeatX: 1,
            texRepeatY: 1,
          })
        );
        const id = preset.id;
        render(true);
        body.querySelector(`[data-material="${id}"]`)?.focus();
      });
    });

    // Switching pattern keeps the material's other settings and resets the
    // texture's own scale, so every pattern starts at a readable size.
    body.querySelectorAll('[data-texture]').forEach((button) => {
      button.addEventListener('click', () => {
        const kind = button.dataset.texture;
        const node = primaryNode();
        if (!node || kind === 'image') return;
        const current = node.texture || 'none';
        if (current !== kind) {
          record(() =>
            updateNodes(ids, {
              texture: kind,
              texScale: 1,
              texRotation: 0,
              texRepeatX: 1,
              texRepeatY: 1,
            })
          );
        }
        render(true);
        body.querySelector(`[data-texture="${kind}"]`)?.focus();
      });
    });

    const uploadButton = body.querySelector('[data-texture-upload]');
    const fileInput = body.querySelector('#tex-file');
    if (uploadButton && fileInput) {
      uploadButton.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        imageFileToDataUrl(file)
          .then((dataUrl) => {
            record(() =>
              updateNodes(ids, {
                texture: 'image',
                texImage: dataUrl,
                texName: file.name.replace(/\.[^.]+$/, '') || 'Your image',
                texScale: 1,
                texRotation: 0,
                texRepeatX: 1,
                texRepeatY: 1,
              })
            );
            render(true);
            toast(`Texture added from ${file.name}. Ctrl+Z removes it.`);
          })
          .catch((error) => toast(error.message || 'That image could not be read.', { tone: 'error' }));
      });
    }

    const name = body.querySelector('#node-name');
    if (name) {
      name.addEventListener('change', () => {
        const value = name.value.trim() || 'Shape';
        record(() => renameNode(ids[0], value));
      });
    }
  }

  function render(force) {
    if (!store.state.lookOpen) {
      key = null;
      return;
    }
    const ids = store.state.selection;
    const node = primaryNode();
    const nextKey = `${ids.join(',')}|${node ? node.type : 'none'}`;
    if (!force && nextKey === key) {
      refreshValues();
      return;
    }
    key = nextKey;
    body.innerHTML = markup(ids, node);
    wire(ids);
    refreshValues();
  }

  store.on('look:change', ({ open }) => {
    panel.dataset.open = String(open);
    panel.setAttribute('aria-hidden', String(!open));
    document.querySelectorAll('[data-action="toggle-look"][aria-controls="look"]').forEach((button) => {
      button.setAttribute('aria-expanded', String(open));
    });
    if (open) render(true);
  });

  store.on('selection:change', () => render(true));
  store.on('scene:change', () => render(false));

  render(true);
}
