/** Keyboard shortcuts. Deliberately its own set, not inherited from any 3D app. */
import { store } from '../engine/store.js';
import { setSelection } from '../engine/scene.js';
import {
  addKeyframe,
  duplicate,
  frameSelection,
  group,
  play,
  redo,
  removeSelected,
  setPaint,
  setSculpt,
  setTool,
  ungroup,
  stepFrame,
  toggleLearn,
  toggleLibrary,
  toggleLight,
  toggleLook,
  toggleMods,
  toggleOutliner,
  toggleStarters,
  undo,
} from './actions.js';

/** The phone drawer is the outermost layer, so Escape shuts it first. */
function closeDrawer() {
  if (document.body.dataset.learn !== 'on') return false;
  toggleLearn(false);
  return true;
}

/** Escape closes the slice that is open before it clears the selection. */
function closeSlice() {
  if (store.state.lookOpen) toggleLook(false);
  else if (store.state.lightOpen) toggleLight(false);
  else if (store.state.modsOpen) toggleMods(false);
  else if (store.state.startersOpen) toggleStarters(false);
  else if (store.state.libraryOpen) toggleLibrary(false);
  else if (store.state.outlinerOpen) toggleOutliner(false);
  else return false;
  return true;
}

export function bindKeyboard() {
  window.addEventListener('keydown', (event) => {
    const target = event.target;
    const typing =
      (target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)) ||
      // An open inline editor keeps Enter and Escape for itself, even when the
      // key lands on the page body because focus slipped.
      Boolean(document.querySelector('[data-inline-edit]'));
    if (typing) {
      // A field keeps Escape for itself, except that it may still shut the drawer.
      if (event.key === 'Escape' && closeDrawer()) event.preventDefault();
      return;
    }

    const mod = event.ctrlKey || event.metaKey;

    if (mod && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault();
      undo();
      return;
    }
    if (mod && (event.key.toLowerCase() === 'y' || (event.key.toLowerCase() === 'z' && event.shiftKey))) {
      event.preventDefault();
      redo();
      return;
    }
    if (mod) return;

    switch (event.key) {
      case '1':
        setTool('move');
        break;
      case '2':
        setTool('rotate');
        break;
      case '3':
        setTool('scale');
        break;
      case 'd':
      case 'D':
        duplicate();
        break;
      case 'g':
      case 'G':
        if (event.shiftKey) ungroup();
        else group();
        break;
      case 'k':
      case 'K':
        addKeyframe();
        break;
      case 'f':
      case 'F':
        frameSelection();
        break;
      case 'Escape':
        if (closeDrawer()) break;
        if (store.state.sculptOn) setSculpt(false);
        else if (store.state.paintOn) setPaint(false);
        else if (!closeSlice()) setSelection([]);
        break;
      case 'Delete':
      case 'Backspace':
        removeSelected();
        break;
      case ',':
        stepFrame(-1);
        break;
      case '.':
        stepFrame(1);
        break;
      case ' ':
        event.preventDefault();
        play();
        break;
      default:
        break;
    }
  });
}
