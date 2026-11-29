/**
 * Draw-from-scratch icon set. Square caps, 24px grid, 1.6 stroke.
 * Kept as path data so tiles can be built without a build step.
 */
const PATHS = {
  cube: '<path d="M12 3.2 20.2 7.8v8.4L12 20.8 3.8 16.2V7.8z"/><path d="M3.8 7.8 12 12.4l8.2-4.6M12 12.4v8.4"/>',
  ball: '<circle cx="12" cy="12" r="8.6"/><ellipse cx="12" cy="12" rx="3.5" ry="8.6"/><path d="M3.6 12h16.8"/>',
  cylinder:
    '<ellipse cx="12" cy="5.6" rx="6.8" ry="2.7"/><path d="M5.2 5.6v12.8c0 1.5 3 2.7 6.8 2.7s6.8-1.2 6.8-2.7V5.6"/>',
  cone: '<path d="M12 3 4.8 19M12 3l7.2 16"/><ellipse cx="12" cy="19" rx="7.2" ry="2.3"/>',
  plane: '<path d="M3 16.6 8.4 8H21l-5.4 8.6z"/><path d="M8.4 8v8.6"/>',
  ring: '<ellipse cx="12" cy="12" rx="9" ry="5.6"/><ellipse cx="12" cy="12" rx="3.4" ry="1.9"/>',
  capsule:
    '<rect x="8.1" y="3.4" width="7.8" height="17.2" rx="3.9"/><path d="M8.1 9.4h7.8M8.1 14.6h7.8"/>',
  pyramid: '<path d="M12 3.4 3.6 19h16.8z"/><path d="M12 3.4v15.6"/><path d="M3.6 19 12 13.4 20.4 19"/>',
  star: '<path d="M12 3.2l2.65 5.9 6.35.6-4.8 4.3 1.4 6.2L12 17.1l-5.6 3.1 1.4-6.2-4.8-4.3 6.35-.6z"/>',
  heart:
    '<path d="M12 20.2 4.5 12.7a4.55 4.55 0 0 1 6.4-6.45L12 7.3l1.1-1.05a4.55 4.55 0 0 1 6.4 6.45z"/>',
  tree: '<path d="M12 3 6.4 11.6h11.2z"/><path d="M12 8.4 4.8 18.6h14.4z"/><path d="M12 18.6v2.4"/>',
  house: '<path d="M4 10.6 12 3.8l8 6.8V20H4z"/><path d="M9.6 20v-5.4h4.8V20"/>',
  car: '<path d="M3.4 16.8v-4.4l2.2-4.4h12.8l2.2 4.4v4.4z"/><circle cx="7.4" cy="16.8" r="1.9"/><circle cx="16.6" cy="16.8" r="1.9"/>',
  chair: '<path d="M7 3.6v10.6h10"/><path d="M7 14.2v6.2M17 14.2v6.2"/><path d="M7 9.4h10"/>',
  table: '<path d="M3.2 9.4h17.6"/><path d="M6 9.4v10M18 9.4v10"/><path d="M3.2 13.6h17.6"/>',
  cloud:
    '<path d="M7.4 18.4h9.2a3.5 3.5 0 0 0 .5-6.9 5.1 5.1 0 0 0-9.7-.7 3.9 3.9 0 0 0 0 7.6z"/>',
  flower:
    '<circle cx="12" cy="8.6" r="2.1"/><circle cx="12" cy="3.9" r="1.9"/><circle cx="16.6" cy="6.9" r="1.9"/><circle cx="14.9" cy="12.4" r="1.9"/><circle cx="9.1" cy="12.4" r="1.9"/><circle cx="7.4" cy="6.9" r="1.9"/><path d="M12 14.6v6.6"/><path d="M12 18.2l3.2-2.1"/>',
  robot:
    '<rect x="7" y="6.6" width="10" height="8.6" rx="1"/><path d="M12 3.4v3.2"/><circle cx="12" cy="3" r="1.2"/><circle cx="9.9" cy="10.4" r="1"/><circle cx="14.1" cy="10.4" r="1"/><path d="M4.8 9.4v4.8M19.2 9.4v4.8"/><path d="M9.4 15.2v2.4M14.6 15.2v2.4"/>',
  apple:
    '<path d="M12 7.6c-3.3-1.9-7 .2-7 4.4 0 4 3 8 5.2 8 .9 0 1.3-.5 1.8-.5s.9.5 1.8.5c2.2 0 5.2-4 5.2-8 0-4.2-3.7-6.3-7-4.4Z"/><path d="M12 7.6c0-1.8.8-3 2.6-3.8"/>',
  search: '<circle cx="10.6" cy="10.6" r="6.2"/><path d="M15.2 15.2 20.4 20.4"/>',
  sculpt:
    '<circle cx="12" cy="12" r="8.2"/><path d="M8.3 8.3 11 11M15.7 8.3 13 11M12 15.6v-2.6"/><path d="M6.6 12h1.6M15.8 12h1.6"/>',
  paint:
    '<path d="M4.6 15.4 14 6a2.6 2.6 0 0 1 3.7 3.7l-9.4 9.4-4.2.5z"/><path d="M12.8 7.2l4 4"/><path d="M4.6 15.4l4 4"/>',
  move: '<path d="M12 3v18M3 12h18"/><path d="M12 3 9.4 5.7M12 3l2.6 2.7M12 21l-2.6-2.7M12 21l2.6-2.7M3 12l2.7-2.6M3 12l2.7 2.6M21 12l-2.7-2.6M21 12l-2.7 2.6"/>',
  rotate: '<path d="M20 12a8 8 0 1 1-2.7-6"/><path d="M20 4v4.4h-4.4"/>',
  scale: '<path d="M4 20 20 4"/><path d="M14 4h6v6"/><path d="M4 14v6h6"/>',
  duplicate: '<rect x="3.5" y="3.5" width="11.5" height="11.5"/><rect x="9" y="9" width="11.5" height="11.5"/>',
  trash: '<path d="M4 7h16M9.2 7V4.4h5.6V7M6.6 7l1 13.4h8.8L17.4 7"/><path d="M10 10.8v6M14 10.8v6"/>',
  group:
    '<rect x="3" y="3" width="18" height="18" stroke-dasharray="3 3"/><rect x="6.6" y="6.6" width="5" height="5"/><rect x="12.6" y="12.6" width="4.6" height="4.6"/>',
  ungroup:
    '<rect x="3.4" y="3.4" width="6.4" height="6.4"/><rect x="14.2" y="14.2" width="6.4" height="6.4"/><path d="M11.4 5h4.4M13.8 3.2 15.6 5l-1.8 1.8M12.6 19H8.2M10.2 17.2 8.4 19l1.8 1.8"/>',
  undo: '<path d="M9 7 4 12l5 5"/><path d="M4 12h9.5a5.5 5.5 0 0 1 5.5 5.5V19"/>',
  redo: '<path d="M15 7l5 5-5 5"/><path d="M20 12h-9.5A5.5 5.5 0 0 0 5 17.5V19"/>',
  download: '<path d="M12 3v12M8 11l4 4 4-4"/><path d="M4 17v3.4h16V17"/>',
  save: '<path d="M4 4h12.5L20 7.5V20H4z"/><path d="M8 4v5.5h7.5V4"/><rect x="8" y="13" width="8" height="7"/>',
  folder: '<path d="M3 6.5h6.5L12 9h9v10.5H3z"/><path d="M3 6.5V19"/>',
  key: '<path d="M12 4l7 8-7 8-7-8z"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.4M12 19v2.4M2.6 12H5M19 12h2.4M5.2 5.2l1.7 1.7M17.1 17.1l1.7 1.7M18.8 5.2l-1.7 1.7M6.9 17.1l-1.7 1.7"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8.2 8.2 0 1 0 10.5 10.5Z"/>',
  play: '<path d="M8 5.5 19 12 8 18.5z"/>',
  pause: '<path d="M9.2 5v14M14.8 5v14"/>',
  prev: '<path d="M18 6.2 9.4 12l8.6 5.8z"/><path d="M6 5.4v13.2"/>',
  next: '<path d="M6 6.2 14.6 12 6 17.8z"/><path d="M18 5.4v13.2"/>',
  spark: '<path d="M12 3.2 13.8 8 18.6 9.8 13.8 11.6 12 16.4 10.2 11.6 5.4 9.8 10.2 8z"/><path d="M18.4 15.4l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z"/>',
  check: '<path d="M4.5 12.5 9.5 17.5 19.5 6.5"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  chevron: '<path d="M9 5l7 7-7 7"/>',
  frame: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  smooth: '<rect x="3.6" y="3.6" width="16.8" height="16.8" rx="7.4"/><path d="M8.4 12h7.2"/>',
  grid: '<rect x="3.6" y="3.6" width="7" height="7"/><rect x="13.4" y="3.6" width="7" height="7"/><rect x="3.6" y="13.4" width="7" height="7"/><rect x="13.4" y="13.4" width="7" height="7"/>',
  mirror:
    '<path d="M12 3v18"/><path d="M9 6.4 3.4 12 9 17.6z"/><path d="M15 6.4 20.6 12 15 17.6z"/>',
  circle:
    '<circle cx="12" cy="4.6" r="2"/><circle cx="18.6" cy="11.4" r="2"/><circle cx="14.4" cy="19" r="2"/><circle cx="5.4" cy="15.6" r="2"/><circle cx="12" cy="12" r="1.6"/>',
  help: '<circle cx="12" cy="12" r="8.6"/><path d="M9.6 9.3a2.6 2.6 0 1 1 3.9 2.3c-.9.6-1.5 1.1-1.5 2.3"/><path d="M12 17.3v.2"/>',
  eye: '<path d="M2.4 12S6 5.8 12 5.8 21.6 12 21.6 12 18 18.2 12 18.2 2.4 12 2.4 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  eyeOff:
    '<path d="M2.4 12S6 5.8 12 5.8 21.6 12 21.6 12 18 18.2 12 18.2 2.4 12 2.4 12Z"/><circle cx="12" cy="12" r="2.8"/><path d="M4.2 4.2 19.8 19.8"/>',
  pencil:
    '<path d="M4 20l1.4-5.6L16.8 3.1a1.9 1.9 0 0 1 2.7 0l1.4 1.4a1.9 1.9 0 0 1 0 2.7L9.6 18.6z"/><path d="M14.8 5.1 18.9 9.2"/>',
};

/** Build an inline SVG element for the given icon name. */
export function iconSvg(name, size = 20) {
  const body = PATHS[name] || PATHS.help;
  return (
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" ` +
    `stroke-width="1.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${body}</svg>`
  );
}

export const ICON_NAMES = Object.keys(PATHS);
