/**
 * AI plans: parse the model's JSON, check every command, describe it in plain
 * language, and apply the whole thing as one undo step.
 *
 * Nothing the model says is trusted. A command it gets wrong is reported and
 * the plan is refused, so a bad answer can never half-build a scene.
 */
import { SHAPES, SHAPE_ORDER } from '../engine/objects.js';
import { MATERIAL_PRESETS } from '../engine/materials.js';
import { TEXTURE_KINDS } from '../engine/textures.js';
import { EASING_ORDER, EASINGS } from '../engine/easing.js';
import { PRESETS } from '../engine/presets.js';
import { applyFrame } from '../engine/animation.js';
import {
  allNodes,
  findEntry,
  makeGroup,
  makeNode,
  setSelection,
  sync,
} from '../engine/scene.js';
import { store } from '../engine/store.js';
import * as history from '../engine/history.js';
import { UI_TARGETS } from './prompt.js';

const MAX_COMMANDS = 40;
const DEG = Math.PI / 180;
const SHAPE_IDS = new Set(SHAPE_ORDER);
const TEXTURE_IDS = new Set(['none', ...TEXTURE_KINDS.map((kind) => kind.id)]);
const MATERIAL_BY_ID = new Map(MATERIAL_PRESETS.map((preset) => [preset.id, preset]));
const TEXTURE_LABEL = new Map(TEXTURE_KINDS.map((kind) => [kind.id, kind.label]));
const EASING_IDS = new Set(EASING_ORDER);
const PRESET_IDS = new Set(Object.keys(PRESETS));

export class PlanError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PlanError';
  }
}

/* --- reading the reply ---------------------------------------------------- */

/** Slice out one balanced {...} block, respecting strings and escapes. */
function balanced(text, start) {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, index + 1);
    }
  }
  return null;
}

/** A JSON object, whether the model wrapped it in fences or prose. */
export function parseReply(text) {
  const raw = String(text ?? '').trim();
  if (!raw) throw new PlanError('The AI sent an empty answer. Try again.');

  const candidates = [];
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) candidates.push(fence[1].trim());
  candidates.push(raw);
  const first = raw.indexOf('{');
  if (first >= 0) {
    const block = balanced(raw, first);
    if (block) candidates.push(block);
  }

  for (const candidate of candidates) {
    try {
      const data = JSON.parse(candidate);
      if (data && typeof data === 'object' && !Array.isArray(data)) return data;
    } catch {
      /* try the next candidate */
    }
  }

  throw new PlanError('The answer was not a JSON object. Ask again — a small rephrase usually fixes it.');
}

/* --- small readers -------------------------------------------------------- */

function cleanText(value, limit) {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n/g, '\n').trim().slice(0, limit);
}

function cleanName(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

function readVector(value, at, errors, min, max) {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value) || value.length !== 3) {
    errors.push(`${at} must be three numbers [x, y, z].`);
    return undefined;
  }
  const numbers = value.map(Number);
  if (!numbers.every(Number.isFinite)) {
    errors.push(`${at} must only contain numbers.`);
    return undefined;
  }
  return numbers.map((number) => Math.min(max, Math.max(min, number)));
}

function readColour(value, at, errors) {
  if (typeof value !== 'string') {
    errors.push(`${at} must be a hex colour like #e05a4f.`);
    return undefined;
  }
  const hex = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(hex)) return hex;
  if (/^#[0-9a-f]{3}$/.test(hex)) {
    return `#${hex
      .slice(1)
      .split('')
      .map((part) => part + part)
      .join('')}`;
  }
  errors.push(`${at} must be a hex colour like #e05a4f.`);
  return undefined;
}

/** Colour, surface and texture fields, as a patch the node can take. */
function readLook(raw, at, errors) {
  const patch = {};

  if (raw.material !== undefined) {
    const id = String(raw.material).toLowerCase();
    const preset = MATERIAL_BY_ID.get(id);
    if (!preset) {
      errors.push(`${at}: "${raw.material}" is not a material. Use ${[...MATERIAL_BY_ID.keys()].join(', ')}.`);
    } else {
      Object.assign(patch, {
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
      });
    }
  }

  if (raw.color !== undefined) {
    const colour = readColour(raw.color, `${at}: color`, errors);
    if (colour) patch.color = colour;
  }

  if (raw.texture !== undefined) {
    const kind = String(raw.texture).toLowerCase();
    if (!TEXTURE_IDS.has(kind)) {
      errors.push(`${at}: "${raw.texture}" is not a texture. Use ${[...TEXTURE_IDS].join(', ')}.`);
    } else {
      patch.texture = kind;
      patch.texScale = 1;
      patch.texRotation = 0;
      patch.texRepeatX = 1;
      patch.texRepeatY = 1;
    }
  }

  [
    ['metalness', 0, 1],
    ['roughness', 0, 1],
    ['glow', 0, 1],
    ['opacity', 0.02, 1],
  ].forEach(([key, min, max]) => {
    if (raw[key] === undefined) return;
    const number = Number(raw[key]);
    if (!Number.isFinite(number)) {
      errors.push(`${at}: ${key} must be a number.`);
      return;
    }
    patch[key] = Math.min(max, Math.max(min, number));
  });

  return patch;
}

function namesPreview(nodes) {
  const names = [...new Set(nodes.map((node) => node.name))];
  if (!names.length) return 'the scene is empty';
  const head = names.slice(0, 8).join(', ');
  return names.length > 8 ? `${head}, …` : head;
}

/** Resolve a model-supplied target to a temp id or a real object. */
function readTarget(value, at, temp, nodes, errors) {
  if (typeof value !== 'string' || !value.trim()) {
    errors.push(`${at}: needs a target name.`);
    return null;
  }
  const key = value.trim();
  if (temp.has(key)) return { key: `t:${key}`, label: temp.get(key) };

  const lower = key.toLowerCase();
  const exact = nodes.find((node) => node.name.toLowerCase() === lower) || nodes.find((node) => node.id === key);
  if (exact) return { key: `id:${exact.id}`, label: exact.name };

  const loose = nodes.filter((node) => {
    const name = node.name.toLowerCase();
    return name.startsWith(`${lower} `) || name.endsWith(` ${lower}`);
  });
  if (loose.length === 1) return { key: `id:${loose[0].id}`, label: loose[0].name };

  errors.push(`${at}: there is no object called "${key}". In the scene: ${namesPreview(nodes)}.`);
  return null;
}

/* --- validation ----------------------------------------------------------- */

export function validateReply(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errors: ['The reply was not a JSON object.'] };
  }

  const errors = [];
  const nodes = allNodes();
  const temp = new Map();
  const commands = [];
  const rawCommands = Array.isArray(data.commands) ? data.commands : [];

  if (data.commands !== undefined && !Array.isArray(data.commands)) {
    errors.push('"commands" must be a list.');
  }
  if (rawCommands.length > MAX_COMMANDS) {
    errors.push(`That plan has ${rawCommands.length} steps; the limit is ${MAX_COMMANDS}.`);
  }

  let openX = 0;

  rawCommands.slice(0, MAX_COMMANDS).forEach((raw, index) => {
    const at = `Step ${index + 1}`;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      errors.push(`${at} is not an object.`);
      return;
    }

    const op = String(raw.op ?? '').toLowerCase();

    if (op === 'add') {
      const type = String(raw.type ?? '').toLowerCase();
      if (!SHAPE_IDS.has(type)) {
        errors.push(`${at}: "${raw.type ?? ''}" is not a shape. Use ${SHAPE_ORDER.join(', ')}.`);
        return;
      }

      let ref = null;
      if (raw.id !== undefined) {
        ref = String(raw.id).trim();
        if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,23}$/.test(ref)) {
          errors.push(`${at}: id must be a short handle like "ball".`);
          ref = null;
        } else if (temp.has(ref)) {
          errors.push(`${at}: id "${ref}" is already used.`);
          ref = null;
        }
      }

      const name = cleanName(raw.name) || `${SHAPES[type].label}`;
      const position =
        readVector(raw.position, `${at}: position`, errors, -30, 30) ?? [openX, SHAPES[type].rest, 0];
      if (raw.position === undefined) openX += 1.6;

      const rotation = readVector(raw.rotation, `${at}: rotation`, errors, -1440, 1440);
      const scale = readVector(raw.scale, `${at}: scale`, errors, 0.02, 12);
      const look = readLook(raw, at, errors);
      const material =
        typeof raw.material === 'string' && MATERIAL_BY_ID.has(raw.material.toLowerCase())
          ? raw.material.toLowerCase()
          : null;

      commands.push({ op: 'add', ref, type, name, position, rotation, scale, look, material });
      if (ref) temp.set(ref, name);
      // The model may refer to the part by the name it just gave it, not only
      // by the temp id. A name that already exists in the scene keeps its own
      // meaning, so the new part does not shadow it.
      if (!nodes.some((node) => node.name.toLowerCase() === name.toLowerCase()) && !temp.has(name)) {
        temp.set(name, name);
      }
      return;
    }

    if (op === 'update') {
      const target = readTarget(raw.target, at, temp, nodes, errors);
      if (!target) return;

      const name = raw.name !== undefined ? cleanName(raw.name) : '';
      const position = readVector(raw.position, `${at}: position`, errors, -30, 30);
      const rotation = readVector(raw.rotation, `${at}: rotation`, errors, -1440, 1440);
      const scale = readVector(raw.scale, `${at}: scale`, errors, 0.02, 12);
      const look = readLook(raw, at, errors);
      const material =
        typeof raw.material === 'string' && MATERIAL_BY_ID.has(raw.material.toLowerCase())
          ? raw.material.toLowerCase()
          : null;

      if (!name && !position && !rotation && !scale && !Object.keys(look).length) {
        errors.push(`${at}: nothing to change on "${target.label}".`);
        return;
      }

      commands.push({ op: 'update', target, name, position, rotation, scale, look, material });
      return;
    }

    if (op === 'group') {
      if (!Array.isArray(raw.targets) || raw.targets.length < 2) {
        errors.push(`${at}: group needs "targets" with two or more names.`);
        return;
      }
      const targets = raw.targets
        .map((value, order) => readTarget(value, `${at}: target ${order + 1}`, temp, nodes, errors))
        .filter(Boolean);
      if (targets.length < 2) {
        errors.push(`${at}: a group needs at least two valid targets.`);
        return;
      }
      if (new Set(targets.map((target) => target.key)).size !== targets.length) {
        errors.push(`${at}: group targets must be different objects.`);
        return;
      }
      const nested = targets.find(
        (target) =>
          target.key.startsWith('id:') &&
          !store.state.objects.some((node) => node.id === target.key.slice(3))
      );
      if (nested) {
        errors.push(`${at}: “${nested.label}” is inside a group. Groups only combine top-level objects.`);
        return;
      }
      commands.push({ op: 'group', targets, label: cleanName(raw.name) || 'Group' });
      return;
    }

    if (op === 'keyframe') {
      const target = readTarget(raw.target, at, temp, nodes, errors);
      if (!target) return;

      const frameNumber = Number(raw.frame);
      if (!Number.isFinite(frameNumber)) {
        errors.push(`${at}: frame must be a number from 1 to ${store.state.frames}.`);
        return;
      }
      const frame = Math.min(store.state.frames, Math.max(1, Math.round(frameNumber)));
      const easing = raw.easing === undefined ? 'easeInOut' : String(raw.easing);
      if (!EASING_IDS.has(easing)) {
        errors.push(`${at}: easing must be ${EASING_ORDER.join(', ')}.`);
        return;
      }

      const position = readVector(raw.position, `${at}: position`, errors, -30, 30);
      const rotation = readVector(raw.rotation, `${at}: rotation`, errors, -1440, 1440);
      const scale = readVector(raw.scale, `${at}: scale`, errors, 0.02, 12);

      commands.push({ op: 'keyframe', target, frame, easing, position, rotation, scale });
      return;
    }

    if (op === 'animate') {
      const target = readTarget(raw.target, at, temp, nodes, errors);
      if (!target) return;
      const preset = String(raw.preset ?? '').toLowerCase();
      if (!PRESET_IDS.has(preset)) {
        errors.push(`${at}: "${raw.preset ?? ''}" is not a motion preset. Use ${[...PRESET_IDS].join(', ')}.`);
        return;
      }
      commands.push({ op: 'animate', target, preset });
      return;
    }

    errors.push(`${at}: "${raw.op ?? ''}" is not a command. Use add, update, group, keyframe or animate.`);
  });

  const say = cleanText(data.say, 400);
  const answer = cleanText(data.answer, 1600);

  const highlight =
    typeof data.highlight === 'string' && UI_TARGETS[data.highlight.trim()]
      ? data.highlight.trim()
      : null;

  if (!rawCommands.length && !answer && !say) {
    errors.push('The reply had no answer and no commands.');
  }
  if (errors.length) return { ok: false, errors };

  return {
    ok: true,
    plan: { say, answer, highlight, commands },
  };
}

/* --- plain-language description ------------------------------------------- */

const vec = (values) => values.map((value) => Number(Number(value).toFixed(2))).join(', ');

function lookWords(command, withNumbers = false) {
  const words = [];
  if (command.look.color) words.push(command.look.color.toUpperCase());
  if (command.material) words.push(MATERIAL_BY_ID.get(command.material)?.label ?? command.material);
  if (command.look.texture && command.look.texture !== 'none') {
    words.push(`${TEXTURE_LABEL.get(command.look.texture) ?? command.look.texture} texture`);
  }
  if (withNumbers && !command.material) {
    if (command.look.metalness !== undefined) words.push(`metal ${Number(command.look.metalness).toFixed(2)}`);
    if (command.look.roughness !== undefined) words.push(`matte ${Number(command.look.roughness).toFixed(2)}`);
  }
  if (command.look.glow) words.push('glowing');
  if (command.look.opacity !== undefined && command.look.opacity < 0.999) words.push('see-through');
  return words;
}

/** One short line per command, for the review card. */
export function describePlan(plan) {
  return plan.commands.map((command) => {
    if (command.op === 'add') {
      const extras = lookWords(command);
      if (command.scale && command.scale.some((value) => Math.abs(value - 1) > 0.01)) {
        extras.push(`scale ${vec(command.scale)}`);
      }
      const where = `at ${vec(command.position)}`;
      return `Add ${SHAPES[command.type].label.toLowerCase()} “${command.name}” ${where}${
        extras.length ? ` — ${extras.join(', ')}` : ''
      }`;
    }

    if (command.op === 'update') {
      const changes = [];
      if (command.name) changes.push(`rename to “${command.name}”`);
      if (command.position) changes.push(`move to ${vec(command.position)}`);
      if (command.rotation) changes.push(`rotate to ${vec(command.rotation)}°`);
      if (command.scale) changes.push(`scale ${vec(command.scale)}`);
      changes.push(...lookWords(command, true));
      return `Change “${command.target.label}” — ${changes.join(', ')}`;
    }

    if (command.op === 'group') {
      return `Group ${command.targets.length} parts as “${command.label}”`;
    }

    if (command.op === 'keyframe') {
      const bits = [];
      if (command.position) bits.push(`position ${vec(command.position)}`);
      if (command.rotation) bits.push(`rotation ${vec(command.rotation)}°`);
      if (command.scale) bits.push(`scale ${vec(command.scale)}`);
      bits.push(`${EASINGS[command.easing]?.label ?? command.easing} easing`);
      return `Key “${command.target.label}” at frame ${command.frame} — ${bits.join(', ')}`;
    }

    return `Add a ${PRESETS[command.preset].label} animation to “${command.target.label}”`;
  });
}

/* --- applying ------------------------------------------------------------- */

export class PlanApplyError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PlanApplyError';
  }
}

/** Everything a refused apply has to put back, detached from the live tree. */
function captureScene() {
  return {
    objects: JSON.parse(JSON.stringify(store.state.objects)),
    selection: [...store.state.selection],
    frame: store.state.frame,
    selectedKeyFrame: store.state.selectedKeyFrame,
  };
}

function restoreScene(snapshot) {
  store.state.objects = snapshot.objects;
  store.state.selection = snapshot.selection.filter((id) => !!findEntry(id));
  store.state.frame = snapshot.frame;
  store.state.selectedKeyFrame = snapshot.selectedKeyFrame;
  sync();
  store.emit('selection:change', { selection: store.state.selection });
  store.emit('frame:change', { frame: store.state.frame });
  store.emit('scene:change');
  store.emit('animation:change');
}

/** Mutate the model for one validated plan; a throw aborts the whole thing. */
function runPlan(plan) {
  const temp = new Map();
  const selection = new Set();
  let created = 0;
  let grouped = 0;
  let keyed = false;

  const idFor = (target) =>
    target ? (target.key.startsWith('t:') ? temp.get(target.key.slice(2)) : target.key.slice(3)) : null;

  const requireNode = (target) => {
    const node = findEntry(idFor(target))?.node;
    if (!node) {
      throw new PlanApplyError(`“${target.label}” is no longer in the scene. Nothing was applied — ask again.`);
    }
    return node;
  };

  plan.commands.forEach((command) => {
      if (command.op === 'add') {
        const node = makeNode(command.type);
        if (command.name) node.name = command.name;
        node.position = [...command.position];
        node.rotation = command.rotation
          ? command.rotation.map((degrees) => degrees * DEG)
          : [SHAPES[command.type].rotX || 0, 0, 0];
        node.scale = [...(command.scale ?? [1, 1, 1])];
        Object.assign(node, command.look);
        store.state.objects.push(node);
        if (command.ref) temp.set(command.ref, node.id);
        if (!temp.has(command.name)) temp.set(command.name, node.id);
        selection.add(node.id);
        created += 1;
        return;
      }

      if (command.op === 'update') {
        const node = requireNode(command.target);
        if (command.name) node.name = command.name;
        if (command.position) node.position = [...command.position];
        if (command.rotation) node.rotation = command.rotation.map((degrees) => degrees * DEG);
        if (command.scale) node.scale = [...command.scale];
        Object.assign(node, command.look);
        selection.add(node.id);
        return;
      }

      if (command.op === 'group') {
        const ids = command.targets.map(idFor).filter(Boolean);
        const picked = store.state.objects.filter((node) => ids.includes(node.id));
        if (ids.length !== command.targets.length || picked.length !== ids.length || picked.length < 2) {
          throw new PlanApplyError('The parts for this group are no longer together, so nothing was applied. Ask again.');
        }

        const center = picked.reduce(
          (acc, node) => {
            acc[0] += node.position[0] / picked.length;
            acc[1] += node.position[1] / picked.length;
            acc[2] += node.position[2] / picked.length;
            return acc;
          },
          [0, 0, 0]
        );
        const group = makeGroup(command.label, center);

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
        picked.forEach((node) => selection.delete(node.id));
        selection.add(group.id);
        grouped += 1;
        return;
      }

      if (command.op === 'keyframe') {
        const node = requireNode(command.target);
        if (!Array.isArray(node.keys)) node.keys = [];
        const pose = {
          frame: command.frame,
          position: [...(command.position ?? node.position)],
          rotation: [
            ...(command.rotation
              ? command.rotation.map((degrees) => degrees * DEG)
              : node.rotation),
          ],
          scale: [...(command.scale ?? node.scale)],
          easing: command.easing,
        };
        const existing = node.keys.find((key) => key.frame === pose.frame);
        if (existing) Object.assign(existing, pose);
        else node.keys.push(pose);
        node.keys.sort((a, b) => a.frame - b.frame);
        keyed = true;
        return;
      }

      if (command.op === 'animate') {
        const node = requireNode(command.target);
        node.keys = PRESETS[command.preset].build(node, store.state.frames);
        keyed = true;
      }
    });

  if (keyed) {
    store.state.frame = 1;
    store.state.selectedKeyFrame = null;
    applyFrame(1);
  }

  sync();
  setSelection([...selection].filter((id) => !!findEntry(id)));
  if (keyed) store.emit('frame:change', { frame: 1 });
  store.emit('scene:change');
  store.emit('animation:change');

  return { created, grouped, keyed };
}

/**
 * Apply a validated plan atomically. If any command fails — a target deleted
 * between preview and Apply, say — the scene, selection and frame are put back
 * and the error explains that nothing was applied.
 */
export function applyPlan(plan) {
  const snapshot = captureScene();
  try {
    return history.record(() => runPlan(plan));
  } catch (error) {
    restoreScene(snapshot);
    if (error instanceof PlanApplyError) throw error;
    throw new PlanApplyError('The plan stopped part-way. The scene was put back, so nothing was applied.');
  }
}
