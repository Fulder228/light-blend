/**
 * Lesson progress: which step the student is on, what is done, which badges
 * are earned, and whether the workspace is in guided or free mode.
 * Persisted in localStorage so a refresh does not lose the place.
 */
import { store } from '../engine/store.js';
import { allNodes } from '../engine/scene.js';

const KEY = 'lb-progress-v1';

function shapeCounts() {
  const counts = {};
  allNodes().forEach((node) => {
    counts[node.type] = (counts[node.type] || 0) + 1;
  });
  return counts;
}

export function loadProgress() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (data && Array.isArray(data.completed)) {
      store.state.progress = {
        completed: data.completed,
        lessons: data.lessons || {},
      };
    }
    if (data?.mode === 'free' || data?.mode === 'guided') store.state.mode = data.mode;
    if (data?.activeLesson) store.state.activeLesson = data.activeLesson;
  } catch {
    /* corrupt storage: start fresh rather than crash */
  }
}

export function saveProgress() {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        completed: store.state.progress.completed,
        lessons: store.state.progress.lessons,
        mode: store.state.mode,
        activeLesson: store.state.activeLesson,
      })
    );
  } catch {
    /* private mode: progress stays in memory */
  }
}

export function lessonState(lessonId) {
  if (!store.state.progress.lessons[lessonId]) {
    store.state.progress.lessons[lessonId] = {
      step: 0,
      done: [],
      skipped: [],
      baseline: shapeCounts(),
    };
  }
  return store.state.progress.lessons[lessonId];
}

export function isComplete(lessonId) {
  return store.state.progress.completed.includes(lessonId);
}

/** Open a lesson, resuming at the saved step when there is one. */
export function openLesson(lessonId) {
  const state = lessonState(lessonId);

  // A lesson with nothing done yet judges "new" shapes against the scene as it
  // is now, so shapes added or loaded since the last visit never count as the
  // student's own work.
  if (state.step === 0 && !state.done.length && !state.skipped.length) {
    state.baseline = shapeCounts();
  }

  store.state.activeLesson = lessonId;
  store.state.mode = 'guided';
  store.state.signals = {};
  store.emit('lesson:change');
  store.emit('mode:change');
  saveProgress();
}

export function restartLesson(lessonId) {
  // openLesson() re-baselines a lesson with nothing done yet.
  store.state.progress.lessons[lessonId] = { step: 0, done: [], skipped: [] };
  openLesson(lessonId);
}

export function leaveLesson() {
  store.state.activeLesson = null;
  store.state.signals = {};
  store.emit('lesson:change');
  saveProgress();
}

export function setStep(lessonId, index) {
  const state = lessonState(lessonId);
  state.step = Math.max(0, index);
  store.emit('lesson:change');
  saveProgress();
}

export function markDone(lessonId, index) {
  const state = lessonState(lessonId);
  if (!state.done.includes(index)) state.done.push(index);
  state.skipped = state.skipped.filter((value) => value !== index);
  store.emit('lesson:change');
  saveProgress();
}

export function markSkipped(lessonId, index) {
  const state = lessonState(lessonId);
  if (!state.skipped.includes(index)) state.skipped.push(index);
  store.emit('lesson:change');
  saveProgress();
}

export function completeLesson(lessonId) {
  const { completed } = store.state.progress;
  if (!completed.includes(lessonId)) completed.push(lessonId);
  store.emit('lesson:change');
  saveProgress();
}

export function setMode(mode) {
  store.state.mode = mode === 'free' ? 'free' : 'guided';
  if (store.state.mode === 'free') {
    store.state.activeLesson = null;
    store.state.signals = {};
  }
  store.emit('mode:change');
  store.emit('lesson:change');
  saveProgress();
}

export function resetProgress() {
  store.state.progress = { completed: [], lessons: {} };
  store.state.activeLesson = null;
  store.state.signals = {};
  store.emit('lesson:change');
  saveProgress();
}
