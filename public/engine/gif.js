/**
 * Animated GIF export.
 *
 * Walks the timeline at a GIF-friendly frame rate, renders each frame through
 * the live renderer, quantises it to a small palette and writes a looping GIF.
 * gifenc (MIT) does the LZW work; everything else is ours.
 */
import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import { viewport } from './viewport.js';
import { store } from './store.js';
import { applyFrame, lastKeyFrame, pause } from './animation.js';

function cssVar(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const yieldToUi = () => new Promise((resolve) => window.setTimeout(resolve, 0));

/**
 * Render frames 1..last keyframe into a looping GIF.
 * Returns { frames, width, height }.
 */
export async function saveGif({ fps = 12, width = 480, filename = 'light-blend.gif' } = {}) {
  const { renderer, scene, camera } = viewport;
  if (!renderer) throw new Error('The viewport is still warming up. Try again in a second.');

  const last = lastKeyFrame();
  if (last < 2) {
    throw new Error('Add a second keyframe later in the timeline to export a GIF.');
  }

  const canvas = renderer.domElement;
  const cssW = canvas.clientWidth || canvas.width;
  const cssH = canvas.clientHeight || canvas.height;
  if (!cssW || !cssH) throw new Error('The viewport has no size yet.');

  const gifW = Math.max(2, Math.min(width, cssW));
  const gifH = Math.max(2, Math.round((gifW * cssH) / cssW));
  const step = Math.max(1, Math.round(24 / fps));
  const delay = Math.round(1000 / fps);

  const sheet = document.createElement('canvas');
  sheet.width = gifW;
  sheet.height = gifH;
  const ctx = sheet.getContext('2d', { willReadFrequently: true });

  const startFrame = store.state.frame;
  pause();

  const gif = GIFEncoder();
  let written = 0;

  try {
    for (let frame = 1; frame <= last; frame += step) {
      applyFrame(frame);
      renderer.render(scene, camera);

      const gradient = ctx.createLinearGradient(0, 0, gifW, gifH);
      gradient.addColorStop(0, cssVar('--stage-a', '#151a20'));
      gradient.addColorStop(1, cssVar('--stage-b', '#0a0d10'));
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, gifW, gifH);
      ctx.drawImage(canvas, 0, 0, gifW, gifH);

      const { data } = ctx.getImageData(0, 0, gifW, gifH);
      const palette = quantize(data, 128);
      const pixels = applyPalette(data, palette);
      gif.writeFrame(pixels, gifW, gifH, { palette, delay, repeat: 0 });
      written += 1;

      // let the page breathe so a long export does not lock the tab
      if (written % 6 === 0) await yieldToUi();
    }
  } finally {
    applyFrame(startFrame);
    renderer.render(scene, camera);
  }

  gif.finish();
  download(new Blob([gif.bytes()], { type: 'image/gif' }), filename);
  return { frames: written, width: gifW, height: gifH };
}
