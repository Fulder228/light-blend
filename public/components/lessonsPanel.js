/**
 * Lessons panel: the lesson list, the step player, badges and the automatic
 * step checks. Lesson content itself comes from lessons/lessons.json.
 */
import { store } from '../engine/store.js';
import { evaluate } from '../engine/checks.js';
import { loadLessons, getLesson } from '../lessons/loader.js';
import {
  completeLesson,
  isComplete,
  leaveLesson,
  lessonState,
  markDone,
  markSkipped,
  openLesson,
  resetProgress,
  restartLesson,
  setStep,
} from '../lessons/progress.js';
import { showSpotlight, hideSpotlight } from './spotlight.js';
import { diagram } from './diagrams.js';
import { iconSvg } from './icons.js';
import { toast } from './toast.js';
import { showPanelTab } from './panels.js';

let data = null;
let loadError = null;
let host = null;
let advanceTimer = null;
let shownStep = '';
let freshStep = false;

/* --- small helpers -------------------------------------------------------- */

function esc(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function rich(value) {
  return esc(value).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

function activeLesson() {
  return store.state.activeLesson ? getLesson(store.state.activeLesson) : null;
}

/* --- mounting ------------------------------------------------------------- */

export async function mountLessonsPanel() {
  host = document.getElementById('lessons-root');
  if (!host) return;

  ['scene:change', 'selection:change', 'tool:change', 'frame:change', 'look:change', 'light:change', 'lighting:change', 'signal:change', 'play:change'].forEach(
    (event) => store.on(event, check)
  );
  store.on('lesson:change', render);
  store.on('mode:change', render);

  host.addEventListener('click', onPanelClick);

  try {
    data = await loadLessons();
  } catch (error) {
    loadError = error;
  }

  applyEntryLink();
  render();
}

/** app.html?lesson=first-shape and app.html?mode=free */
function applyEntryLink() {
  const params = new URLSearchParams(window.location.search);
  const wanted = params.get('lesson');
  if (wanted && data?.lessons.some((lesson) => lesson.id === wanted)) {
    openLesson(wanted);
  }
  if (params.get('mode') === 'free') {
    store.state.mode = 'free';
    store.state.activeLesson = null;
    store.emit('mode:change');
    render();
  }
}

/* --- automatic checks ----------------------------------------------------- */

function check() {
  if (!data || store.state.mode !== 'guided' || !store.state.activeLesson) return;
  const lesson = activeLesson();
  if (!lesson) return;

  const state = lessonState(lesson.id);
  if (state.step >= lesson.steps.length) return;
  if (state.done.includes(state.step)) return;

  const step = lesson.steps[state.step];
  if (!step?.check || step.check.type === 'manual') return;

  // This evaluation belongs to the moment the step appeared. Once it is used
  // up, any later pass is the student's own doing.
  const satisfiedOnOpen = freshStep;
  freshStep = false;

  if (!evaluate(step.check, { baseline: state.baseline })) return;

  // A step that was already true the moment it opened shows as done but waits
  // for Next, so nothing rushes past unread. A check that only turns true
  // afterwards (a real action) advances on its own.
  markDone(lesson.id, state.step);
  if (!satisfiedOnOpen) {
    scheduleAdvance(lesson.id, state.step);
  }
}

function scheduleAdvance(lessonId, stepIndex) {
  window.clearTimeout(advanceTimer);
  advanceTimer = window.setTimeout(() => {
    advanceTimer = null;
    if (store.state.mode !== 'guided') return;
    if (store.state.activeLesson !== lessonId) return;
    if (lessonState(lessonId).step !== stepIndex) return;
    advance(lessonId);
  }, 1300);
}

function advance(lessonId) {
  window.clearTimeout(advanceTimer);
  advanceTimer = null;

  const lesson = getLesson(lessonId);
  if (!lesson) return;
  const state = lessonState(lessonId);

  if (state.step >= lesson.steps.length - 1) {
    markDone(lessonId, state.step);
    completeLesson(lessonId);
    setStep(lessonId, lesson.steps.length);
    toast(`Badge earned: ${lesson.badge.label}.`);
    return;
  }
  setStep(lessonId, state.step + 1);
}

/* --- panel events --------------------------------------------------------- */

function onPanelClick(event) {
  const lessonButton = event.target.closest('[data-lesson-id]');
  if (lessonButton) {
    openLesson(lessonButton.dataset.lessonId);
    showPanelTab(0);
    return;
  }

  if (event.target.closest('[data-lesson-back]')) {
    leaveLesson();
    return;
  }

  const restart = event.target.closest('[data-lesson-restart]');
  if (restart) {
    restartLesson(restart.dataset.lessonRestart);
    return;
  }

  if (event.target.closest('[data-progress-reset]')) {
    resetProgress();
    toast('Lesson progress cleared.');
    return;
  }

  if (event.target.closest('[data-retry]')) {
    window.location.reload();
    return;
  }

  const lesson = activeLesson();
  if (!lesson) return;
  const state = lessonState(lesson.id);
  const step = lesson.steps[state.step];

  if (event.target.closest('[data-step-next]')) {
    if (step?.check?.type === 'manual') markDone(lesson.id, state.step);
    advance(lesson.id);
    return;
  }

  if (event.target.closest('[data-step-skip]')) {
    markSkipped(lesson.id, state.step);
    advance(lesson.id);
    return;
  }

  if (event.target.closest('[data-step-back]')) {
    setStep(lesson.id, state.step - 1);
  }
}

/* --- rendering ------------------------------------------------------------ */

function render() {
  if (!host) return;

  if (loadError) {
    host.innerHTML = errorView();
    hideSpotlight();
    return;
  }
  if (!data) {
    host.innerHTML = '<p class="panel-note">Loading lessons…</p>';
    return;
  }

  const lesson = activeLesson();
  if (store.state.mode === 'free' || !lesson) {
    host.innerHTML = listView();
    hideSpotlight();
    return;
  }

  const state = lessonState(lesson.id);
  const stepId = `${lesson.id}:${state.step}`;
  if (stepId !== shownStep) {
    shownStep = stepId;
    freshStep = true;
  }
  host.innerHTML = state.step >= lesson.steps.length ? completionView(lesson) : stepperView(lesson, state);
  updateSpotlight();
  check();
}

function updateSpotlight() {
  const lesson = activeLesson();
  if (!lesson || store.state.mode !== 'guided') {
    hideSpotlight();
    return;
  }
  const state = lessonState(lesson.id);
  if (state.step >= lesson.steps.length) {
    hideSpotlight();
    return;
  }
  const step = lesson.steps[state.step];
  if (step?.target) showSpotlight(step.target);
  else hideSpotlight();
}

function errorView() {
  return `
    <div class="lesson-error">
      <p class="eyebrow">Lessons</p>
      <h2 class="panel-title" style="margin-top:.7rem">Lessons did not load</h2>
      <p class="panel-sub">${esc(loadError?.message || 'Unknown problem.')}</p>
      <p class="panel-note" style="margin-top:.8rem">The editor still works — add shapes and use the tools as usual.</p>
      <button class="btn btn--sm" type="button" data-retry style="margin-top:1rem">Try again</button>
    </div>`;
}

function listView() {
  const all = data.lessons;
  const completed = all.filter((lesson) => isComplete(lesson.id));
  const percent = Math.round((completed.length / all.length) * 100);
  const free = store.state.mode === 'free';

  const badges = completed
    .map(
      (lesson) =>
        `<span class="badge-dot" title="${esc(lesson.badge.label)} badge">${iconSvg(lesson.badge.icon, 14)}</span>`
    )
    .join('');

  return `
    <header class="lesson-head">
      <div class="lesson-head__row">
        <p class="eyebrow">${free ? 'Free create' : 'Guided lessons'}</p>
        <span class="chip">${completed.length} / ${all.length}</span>
      </div>
      <h2 class="panel-title">${free ? 'No lessons, no rules.' : 'Your first ten minutes'}</h2>
      <p class="panel-sub">${
        free
          ? 'The whole workspace is yours. Every lesson below is still one click away.'
          : 'Each step checks itself, points at the right button, and can be skipped.'
      }</p>
      <div class="progress-track" role="progressbar" aria-label="Lessons finished"
        aria-valuemin="0" aria-valuemax="${all.length}" aria-valuenow="${completed.length}">
        <span style="width:${percent}%"></span>
      </div>
      ${badges ? `<div class="badge-strip">${badges}</div>` : ''}
      <p class="lesson-head__meta">${
        completed.length === 0
          ? 'No badges yet — the first one takes about two minutes.'
          : `${completed.length} of ${all.length} badges earned.`
      }</p>
    </header>

    <div class="lesson-list">
      ${all.map((lesson, index) => lessonItem(lesson, index)).join('')}
    </div>

    ${free ? freeTips() : ''}

    <div class="lesson-foot">
      <span class="panel-note">Progress is saved in this browser.</span>
      <button class="link-btn" type="button" data-progress-reset>Reset progress</button>
    </div>`;
}

function freeTips() {
  return `
    <div class="free-tips">
      <p class="eyebrow">Three things to try</p>
      <div class="quicklist">
        <div class="quicklist__item">
          <span class="quicklist__tick">${iconSvg('plus', 11)}</span>
          <div class="quicklist__text"><b>Stack two shapes</b><span>Then press G to group them and move the pair.</span></div>
        </div>
        <div class="quicklist__item">
          <span class="quicklist__tick">${iconSvg('plus', 11)}</span>
          <div class="quicklist__text"><b>Rig a light</b><span>Scene light changes the whole mood in four sliders.</span></div>
        </div>
        <div class="quicklist__item">
          <span class="quicklist__tick">${iconSvg('plus', 11)}</span>
          <div class="quicklist__text"><b>Add one keyframe</b><span>Select a shape, press K, then scrub the timeline.</span></div>
        </div>
      </div>
    </div>`;
}

function lessonItem(lesson, index) {
  const complete = isComplete(lesson.id);
  const state = store.state.progress.lessons[lesson.id];
  const inProgress = !complete && state && state.step > 0;
  const meta = complete
    ? `Badge earned · ${lesson.steps.length} steps`
    : inProgress
      ? `Continue at step ${Math.min(state.step + 1, lesson.steps.length)}`
      : `${lesson.steps.length} steps · ${lesson.minutes} min`;

  return `
    <button class="lesson-item${complete ? ' is-done' : ''}" type="button" data-lesson-id="${lesson.id}">
      <span class="lesson-item__num">${String(index + 1).padStart(2, '0')}</span>
      <span class="lesson-item__main">
        <strong>${esc(lesson.title)}</strong>
        <em>${meta}</em>
      </span>
      <span class="lesson-item__mark" aria-hidden="true">${complete ? iconSvg('check', 13) : iconSvg('chevron', 13)}</span>
    </button>`;
}

function stepperView(lesson, state) {
  const step = lesson.steps[state.step];
  const total = lesson.steps.length;
  const done = state.done.includes(state.step);
  const manual = step.check?.type === 'manual';
  const last = state.step === total - 1;

  return `
    <header class="step-head">
      <button class="icon-btn" type="button" data-lesson-back aria-label="Back to all lessons">
        ${iconSvg('chevron', 15)}
      </button>
      <div class="step-head__titles">
        <p class="eyebrow">Lesson ${lesson.number} · ${esc(lesson.badge.label)}</p>
        <h2 class="step-head__title">${esc(lesson.title)}</h2>
      </div>
      <span class="chip">${state.step + 1} / ${total}</span>
    </header>

    <div class="segbar" role="progressbar" aria-label="Lesson progress"
      aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${state.done.length + state.skipped.length}">
      ${lesson.steps
        .map(
          (_, index) =>
            `<span class="segbar__bit${state.done.includes(index) ? ' is-done' : ''}${
              state.skipped.includes(index) ? ' is-skipped' : ''
            }"></span>`
        )
        .join('')}
    </div>

    <article class="step-card${done ? ' is-done' : ''}">
      <div class="step-card__art">${diagram(step.illustration)}</div>
      <p class="step-card__kicker">Step ${state.step + 1} of ${total}</p>
      <h3 class="step-card__title">${rich(step.title)}</h3>
      <p class="step-card__text">${rich(step.text)}</p>
      ${step.hint ? `<p class="step-card__hint">${rich(step.hint)}</p>` : ''}
      ${done ? `<p class="step-card__done">${iconSvg('check', 12)} Done</p>` : ''}
    </article>

    <div class="step-actions">
      <button class="btn btn--sm btn--quiet" type="button" data-step-back ${state.step === 0 ? 'disabled' : ''}>Back</button>
      ${done || manual ? '' : '<button class="btn btn--sm btn--quiet" type="button" data-step-skip>Skip</button>'}
      <button class="btn btn--sm btn--accent" type="button" data-step-next ${done || manual ? '' : 'disabled'}>
        ${manual ? 'Got it' : last ? 'Finish' : 'Next'}
      </button>
    </div>`;
}

function completionView(lesson) {
  const all = data.lessons;
  const index = all.findIndex((entry) => entry.id === lesson.id);
  const next = all[index + 1] || null;

  return `
    <div class="badge-card">
      <div class="badge-card__glyph">${iconSvg(lesson.badge.icon, 30)}</div>
      <p class="eyebrow">Badge earned</p>
      <h2 class="badge-card__title">${esc(lesson.badge.label)}</h2>
      <p class="panel-sub">${esc(lesson.summary)}</p>
      <div class="badge-card__meta">
        <span>${esc(lesson.title)}</span>
        <span>${lesson.steps.length} steps</span>
      </div>
      <div class="badge-card__actions">
        ${
          next
            ? `<button class="btn btn--sm btn--accent" type="button" data-lesson-id="${next.id}">Next: ${esc(next.title)}</button>`
            : `<button class="btn btn--sm btn--accent" type="button" data-lesson-back>All lessons</button>`
        }
        <button class="btn btn--sm btn--quiet" type="button" data-lesson-restart="${lesson.id}">Do it again</button>
      </div>
      <button class="link-btn" type="button" data-lesson-back>Back to all lessons</button>
    </div>`;
}
