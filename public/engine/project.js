/** Project files: save and open a scene as JSON. */
import { store } from './store.js';
import * as scene from './scene.js';
import * as history from './history.js';

export function buildProject() {
  return {
    format: 'light-blend-project',
    version: 1,
    savedAt: new Date().toISOString(),
    frames: store.state.frames,
    lighting: { ...store.state.lighting },
    objects: store.state.objects,
  };
}

export function saveProject(filename = 'light-blend-scene.json') {
  const data = JSON.stringify(buildProject(), null, 2);
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
  store.flag('json');
}

/** Replace the scene with a parsed project. Throws when the data is not a scene. */
export function applyProject(data) {
  scene.load(data);
  if (data.lighting) {
    store.state.lighting = { ...store.state.lighting, ...data.lighting };
    store.emit('lighting:change');
  }
  if (Number.isFinite(data.frames)) store.state.frames = data.frames;
  history.reset();
  store.emit('project:loaded');
}

/** Read a .json project file and replace the scene. Throws on bad files. */
export function loadProjectFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('That file could not be read.'));
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        applyProject(data);
        store.flag('jsonLoaded');
        resolve(data);
      } catch (error) {
        reject(error instanceof Error ? error : new Error('That file could not be read.'));
      }
    };
    reader.readAsText(file);
  });
}

/** Native file picker, created on demand so no markup is needed. */
export function pickProjectFile(onFile) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.style.display = 'none';
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    input.remove();
    if (file) onFile(file);
  });
  document.body.appendChild(input);
  input.click();
}
