/** Editor entry point: boots the engine, lessons, then the UI. */
import { initViewport, applyViewportTheme, applyLighting, viewport } from './engine/viewport.js';
import { initScene } from './engine/scene.js';
import { initSelection } from './engine/selection.js';
import { initSculpt } from './engine/sculpt.js';
import { initPaint } from './engine/paint.js';
import { initAnimation } from './engine/animation.js';
import { initAutosave } from './engine/autosave.js';
import { store } from './engine/store.js';
import * as sceneApi from './engine/scene.js';
import * as history from './engine/history.js';
import { loadProgress } from './lessons/progress.js';
import { initTheme } from './components/theme.js';
import { bindActions } from './components/actions.js';
import { initSpotlight } from './components/spotlight.js';
import { mountToolbar } from './components/toolbar.js';
import { mountInspector } from './components/inspector.js';
import { mountLightPanel } from './components/lightPanel.js';
import { mountModsPanel } from './components/modsPanel.js';
import { mountStartersPanel } from './components/startersPanel.js';
import { mountLibraryPanel } from './components/libraryPanel.js';
import { mountOutlinerPanel } from './components/outlinerPanel.js';
import { mountTopbar } from './components/topbar.js';
import { mountTimeline } from './components/timeline.js';
import { mountLessonsPanel } from './components/lessonsPanel.js';
import { mountAssistantPanel } from './components/assistantPanel.js';
import { mountEmptyState } from './components/emptyState.js';
import { mountPanels } from './components/panels.js';
import { bindKeyboard } from './components/keyboard.js';
import { toast } from './components/toast.js';

initTheme();

const host = document.getElementById('viewport');
const boot = initViewport(host);

if (!boot.ok) {
  document.getElementById('vp-center').innerHTML = `
    <div class="vp-error">
      <h2>3D could not start in this browser</h2>
      <p>
        Light Blend needs WebGL 2. Try a current Chrome, Edge or Firefox with hardware
        acceleration switched on, then reload this page.
      </p>
    </div>`;
  toast('The 3D viewport needs WebGL 2 to run.', { tone: 'error' });
} else {
  initScene();
  initSelection();
  initSculpt();
  initPaint();
  initSpotlight();
  loadProgress();
  initAutosave();
  initAnimation();

  mountToolbar();
  mountInspector();
  mountLightPanel();
  mountModsPanel();
  mountStartersPanel();
  mountLibraryPanel();
  mountOutlinerPanel();
  mountTopbar();
  mountTimeline();
  mountEmptyState();
  mountPanels();
  bindActions();
  bindKeyboard();
  mountLessonsPanel();
  mountAssistantPanel();

  applyViewportTheme(document.documentElement.dataset.theme);
  applyLighting(store.state.lighting);
  window.addEventListener('lb:theme', (event) => applyViewportTheme(event.detail.theme));
  store.on('lighting:change', () => applyLighting(store.state.lighting));

  // small debug handle, useful in the console and for automated checks
  window.__lb = { store, viewport, scene: sceneApi, history };

  try {
    if (!localStorage.getItem('lb-seen')) {
      localStorage.setItem('lb-seen', '1');
      window.setTimeout(
        () => toast('Tip: press 1, 2 or 3 to switch between Move, Rotate and Scale.'),
        900
      );
    }
  } catch {
    /* storage blocked: no tip, no problem */
  }
}
