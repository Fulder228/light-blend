/** Timeline shelf: ruler, playhead, draggable keyframes, easing and playback. */
import { store } from '../engine/store.js';
import { setFrame, stepFrame, deleteKeyframe, setEasing } from './actions.js';
import {
  hasKeys,
  isPlaying,
  keyFramesOfSelection,
  keysAtFrame,
  moveKeyframe,
  pause,
  selectKeyframe,
} from '../engine/animation.js';
import { findEntry } from '../engine/scene.js';
import { PRESETS } from '../engine/presets.js';
import { EASINGS } from '../engine/easing.js';
import * as history from '../engine/history.js';
import { iconSvg } from './icons.js';

export function mountTimeline() {
  const ruler = document.getElementById('ruler');
  const playhead = document.getElementById('playhead');
  const frameNum = document.getElementById('frame-num');
  const frameTotal = document.getElementById('frame-total');
  const hint = document.getElementById('timeline-hint');
  const playBtn = document.querySelector('[data-action="play"]');
  const keyBtn = document.querySelector('[data-action="add-keyframe"]');
  const keyLabel = document.querySelector('[data-key-label]');
  const deleteBtn = document.querySelector('[data-action="delete-keyframe"]');
  const easingSelect = document.getElementById('easing');
  const presetRow = document.getElementById('presets');
  if (!ruler) return;

  /* one-click motion, built from the preset table so labels never drift */
  if (presetRow) {
    presetRow.innerHTML = `<span class="presets__label">Motion</span>${Object.entries(PRESETS)
      .map(
        ([name, preset]) =>
          `<button class="preset" type="button" data-action="preset" data-preset="${name}" title="${preset.note}">${preset.label}</button>`
      )
      .join('')}`;
  }

  frameTotal.textContent = String(store.state.frames);
  ruler.setAttribute('aria-valuemax', String(store.state.frames));

  /* ticks + frame numbers */
  const ticks = document.createDocumentFragment();
  for (let frame = 1; frame <= store.state.frames; frame += 1) {
    const major = (frame - 1) % 10 === 0;
    const percent = ((frame - 1) / (store.state.frames - 1)) * 100;

    const tick = document.createElement('div');
    tick.className = `ruler__tick${major ? ' ruler__tick--major' : ''}`;
    tick.style.left = `${percent}%`;
    ticks.appendChild(tick);

    if (major) {
      const label = document.createElement('span');
      label.className = 'ruler__num';
      label.style.left = `${percent}%`;
      label.textContent = String(frame);
      ticks.appendChild(label);
    }
  }
  ruler.prepend(ticks);

  /* Keyframe diamonds sit beside the ruler, not inside it: a slider's children
     are presentational, which would hide these real buttons from screen readers. */
  const keyLayer = document.createElement('div');
  keyLayer.className = 'ruler__keys';
  keyLayer.setAttribute('role', 'group');
  keyLayer.setAttribute('aria-label', 'Keyframes of the selection');
  (ruler.parentElement ?? ruler).appendChild(keyLayer);

  const percentFor = (frame) => ((frame - 1) / (store.state.frames - 1)) * 100;

  const place = () => {
    playhead.style.left = `${percentFor(store.state.frame)}%`;
    frameNum.textContent = String(store.state.frame).padStart(2, '0');
    ruler.setAttribute('aria-valuenow', String(store.state.frame));
    ruler.setAttribute('aria-valuetext', `Frame ${store.state.frame} of ${store.state.frames}`);
  };

  const selectedKeyFrame = () =>
    store.state.selectedKeyFrame === store.state.frame ? store.state.selectedKeyFrame : null;

  const sync = () => {
    place();

    const frames = keyFramesOfSelection();
    const selected = selectedKeyFrame();

    keyLayer.innerHTML = frames
      .map((frame) => {
        const key = keysAtFrame(frame)[0]?.key;
        const tone = EASINGS[key?.easing ?? store.state.easing]?.label ?? 'Linear';
        const on = frame === selected ? ' is-selected' : '';
        return `<button type="button" class="ruler__key${on}" data-key-frame="${frame}" style="left:${percentFor(
          frame
        )}%" title="Frame ${frame} · ${tone}. Drag to retime." aria-label="Keyframe at frame ${frame}, ${tone}. Drag to move it."></button>`;
      })
      .join('');

    const keyHere = keysAtFrame(store.state.frame).length > 0;
    if (keyBtn) keyBtn.disabled = store.state.selection.length === 0;
    if (presetRow) {
      presetRow.querySelectorAll('.preset').forEach((button) => {
        button.disabled = store.state.selection.length === 0;
      });
    }
    if (keyLabel) keyLabel.textContent = keyHere ? 'Update keyframe' : 'Add keyframe';
    if (deleteBtn) deleteBtn.disabled = selected === null || !keyHere;
    if (playBtn) {
      const playing = isPlaying();
      playBtn.disabled = !hasKeys();
      playBtn.innerHTML = iconSvg(playing ? 'pause' : 'play', 16);
      playBtn.setAttribute('aria-label', playing ? 'Pause animation' : 'Play animation');
      playBtn.title = playing ? 'Pause (Space)' : 'Play (Space)';
    }

    /* easing selector follows the selected key, or the default for new keys */
    const key = keyHere ? keysAtFrame(store.state.frame)[0]?.key : null;
    const value = key?.easing ?? store.state.easing;
    if (easingSelect) {
      if (document.activeElement !== easingSelect) easingSelect.value = value;
      const where = key ? `Easing of the keyframe at frame ${store.state.frame}` : 'Easing for new keyframes';
      easingSelect.setAttribute('aria-label', where);
      easingSelect.title = `${where}: ${EASINGS[value]?.note ?? ''}`;
      easingSelect.dataset.mode = key ? 'key' : 'new';
    }

    if (hint) hint.textContent = hintText(frames.length, key?.easing ?? store.state.easing, selected);
  };

  function hintText(count, easingName, selected) {
    const ids = store.state.selection;
    if (!ids.length) return 'Select a shape, then press K or pick a motion preset.';
    const name = findEntry(ids[0])?.node.name ?? 'Selection';
    const tone = (EASINGS[easingName] ?? EASINGS.linear).label.toLowerCase();
    if (selected !== null) return `Frame ${selected} · ${tone} easing · drag the diamond to retime it.`;
    if (!count) return `${name} has no keyframes yet. At frame ${store.state.frame}, press K to add one.`;
    return `${name}: ${count} keyframe${count === 1 ? '' : 's'} · ${tone} easing · Space plays.`;
  }

  store.on('frame:change', sync);
  store.on('selection:change', sync);
  store.on('scene:change', sync);
  store.on('play:change', sync);
  store.on('animation:change', sync);
  store.on('project:loaded', () => {
    frameTotal.textContent = String(store.state.frames);
    ruler.setAttribute('aria-valuemax', String(store.state.frames));
    sync();
  });
  sync();

  /* scrubbing */
  const frameFromX = (clientX) => {
    const rect = ruler.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return 1 + Math.round(ratio * (store.state.frames - 1));
  };

  let scrubbing = false;
  ruler.addEventListener('pointerdown', (event) => {
    scrubbing = true;
    if (isPlaying()) pause();
    try {
      ruler.setPointerCapture(event.pointerId);
    } catch {
      /* synthetic or already-released pointer: scrubbing still works */
    }
    setFrame(frameFromX(event.clientX));
  });
  ruler.addEventListener('pointermove', (event) => {
    if (scrubbing) setFrame(frameFromX(event.clientX));
  });
  ruler.addEventListener('pointerup', () => {
    scrubbing = false;
  });
  ruler.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      stepFrame(-1);
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      stepFrame(1);
    }
  });

  /* keyframe selection + drag-to-retime */
  let drag = null;

  const onMove = (event) => {
    if (!drag) return;
    const frame = frameFromX(event.clientX);
    if (frame === drag.to) return;
    if (!drag.moved) {
      history.begin();
      drag.moved = true;
    }
    if (moveKeyframe(drag.to, frame)) {
      drag.to = frame;
      setFrame(frame);
    }
  };

  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    if (drag?.moved) history.end();
    drag = null;
  };

  keyLayer.addEventListener('pointerdown', (event) => {
    const diamond = event.target.closest('[data-key-frame]');
    if (!diamond) return;
    event.preventDefault();
    event.stopPropagation();
    const frame = Number(diamond.dataset.keyFrame);
    selectKeyframe(frame);
    setFrame(frame);
    drag = { to: frame, moved: false };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
    window.addEventListener('pointercancel', onUp, { once: true });
  });

  keyLayer.addEventListener('click', (event) => {
    const diamond = event.target.closest('[data-key-frame]');
    if (!diamond) return;
    event.preventDefault();
    selectKeyframe(Number(diamond.dataset.keyFrame));
    setFrame(Number(diamond.dataset.keyFrame));
  });

  if (easingSelect) {
    easingSelect.addEventListener('change', () => setEasing(easingSelect.value));
  }
}
