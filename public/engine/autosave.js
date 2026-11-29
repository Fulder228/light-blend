/**
 * Autosave: keep the scene in this browser so a reload resumes it.
 *
 * The saved copy is the same shape as a project file, so opening one file and
 * restoring a session can never drift apart. Writing is debounced, flushed when
 * the tab is hidden, and skipped entirely for an empty scene.
 */
import { store } from './store.js';
import { buildProject, applyProject } from './project.js';
import { toast } from '../components/toast.js';

const KEY = 'lb-scene-v1';
let timer = null;

function write() {
  window.clearTimeout(timer);
  timer = null;
  try {
    if (!store.state.objects.length) {
      localStorage.removeItem(KEY);
      return;
    }
    localStorage.setItem(KEY, JSON.stringify(buildProject()));
  } catch {
    /* storage blocked or full: the session still works */
  }
}

function schedule() {
  window.clearTimeout(timer);
  timer = window.setTimeout(write, 500);
}

/** Load the last saved scene. Returns false when there is nothing usable. */
function restore() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return false;
  }
  if (!raw) return false;

  try {
    const data = JSON.parse(raw);
    const usable =
      Array.isArray(data.objects) &&
      data.objects.length > 0 &&
      data.objects.every(
        (node) => node && typeof node.id === 'string' && typeof node.type === 'string'
      );
    if (!usable) throw new Error('Unusable autosave.');
    applyProject(data);
    return true;
  } catch {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    return false;
  }
}

export function initAutosave() {
  const restored = restore();

  store.on('scene:change', schedule);
  store.on('lighting:change', schedule);
  window.addEventListener('pagehide', write);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') write();
  });

  if (restored) toast('Restored your last scene.');
}
