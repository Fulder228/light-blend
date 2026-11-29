/**
 * Spotlight coach mark: a cut-out outline around one real control, with an
 * arrow and a label. Never blocks clicks - the student must be able to use the
 * highlighted button.
 */
let root = null;
let wanted = null;
let raf = null;
/* the lesson coach mark is the base; the assistant can flash over it briefly */
let base = null;
let flash = null;
let flashTimer = null;

const PARTS = {};

export function initSpotlight() {
  if (root) return;

  root = document.createElement('div');
  root.className = 'spotlight';
  root.hidden = true;
  root.innerHTML = `
    <div class="spotlight__box">
      <span class="spotlight__corner spotlight__corner--tl"></span>
      <span class="spotlight__corner spotlight__corner--tr"></span>
      <span class="spotlight__corner spotlight__corner--bl"></span>
      <span class="spotlight__corner spotlight__corner--br"></span>
      <span class="spotlight__pulse"></span>
    </div>
    <div class="spotlight__arrow"></div>
    <div class="spotlight__label"></div>`;
  document.body.appendChild(root);

  PARTS.box = root.querySelector('.spotlight__box');
  PARTS.arrow = root.querySelector('.spotlight__arrow');
  PARTS.label = root.querySelector('.spotlight__label');

  window.addEventListener('resize', position);
  window.addEventListener('scroll', position, true);
}

export function showSpotlight(target) {
  if (!target || !target.selector) {
    hideSpotlight();
    return;
  }
  // A new lesson mark wins over a lingering assistant flash.
  if (flashTimer) {
    window.clearTimeout(flashTimer);
    flashTimer = null;
  }
  flash = null;
  base = target;
  refresh();
}

export function hideSpotlight() {
  base = null;
  refresh();
}

/** Point at one control for a few seconds, then fall back to the lesson mark. */
export function flashSpotlight(target, ms = 6000) {
  if (!root || !target?.selector) return;

  // On a short screen the rail scrolls, so a real control can sit below the
  // fold. Bring it into view first, or the outline would have nothing to sit on.
  const node = document.querySelector(target.selector);
  if (node) {
    const rect = node.getBoundingClientRect();
    const visible =
      rect.width > 2 &&
      rect.height > 2 &&
      rect.bottom > 0 &&
      rect.top < window.innerHeight &&
      rect.right > 0 &&
      rect.left < window.innerWidth;
    if (!visible) node.scrollIntoView({ block: 'center', inline: 'nearest' });
  }

  if (flashTimer) window.clearTimeout(flashTimer);
  flash = target;
  refresh();
  flashTimer = window.setTimeout(() => {
    flash = null;
    flashTimer = null;
    refresh();
  }, Math.max(1200, ms));
}

function refresh() {
  if (!root) return;
  wanted = flash ?? base;

  if (!wanted) {
    root.hidden = true;
    if (raf) cancelAnimationFrame(raf);
    raf = null;
    return;
  }

  root.hidden = false;
  position();
  if (!raf) raf = requestAnimationFrame(loop);
}

function loop() {
  raf = null;
  if (!wanted) return;
  position();
  raf = requestAnimationFrame(loop);
}

function position() {
  if (!root || !wanted) return;

  const node = document.querySelector(wanted.selector);
  if (!node) {
    root.hidden = true;
    return;
  }

  const rect = node.getBoundingClientRect();
  const onScreen =
    rect.width > 2 &&
    rect.height > 2 &&
    rect.bottom > 0 &&
    rect.top < window.innerHeight &&
    rect.right > 0 &&
    rect.left < window.innerWidth;

  if (!onScreen) {
    root.hidden = true;
    return;
  }
  root.hidden = false;

  const pad = 6;
  PARTS.box.style.left = `${rect.left - pad}px`;
  PARTS.box.style.top = `${rect.top - pad}px`;
  PARTS.box.style.width = `${rect.width + pad * 2}px`;
  PARTS.box.style.height = `${rect.height + pad * 2}px`;

  const onLeftHalf = rect.left + rect.width / 2 < window.innerWidth * 0.5;
  const arrowLeft = onLeftHalf ? rect.right + pad + 6 : rect.left - pad - 20;
  const arrowTop = rect.top + rect.height / 2 - 9;
  PARTS.arrow.style.left = `${arrowLeft}px`;
  PARTS.arrow.style.top = `${arrowTop}px`;
  PARTS.arrow.classList.toggle('is-left', onLeftHalf);

  PARTS.label.textContent = wanted.label || 'Here';
  const labelWidth = Math.max(64, Math.min(190, (wanted.label || '').length * 7.4 + 22));
  let labelLeft = onLeftHalf
    ? rect.left - 4
    : rect.right + pad + 22;
  labelLeft = Math.min(Math.max(8, labelLeft), window.innerWidth - labelWidth - 8);

  const below = rect.bottom + 46 < window.innerHeight;
  const labelTop = below ? rect.bottom + pad + 10 : rect.top - pad - 32;

  PARTS.label.style.left = `${labelLeft}px`;
  PARTS.label.style.top = `${labelTop}px`;
  PARTS.label.style.width = `${labelWidth}px`;
}
