/**
 * The assistant's knowledge base.
 *
 * Each topic holds plain-language keywords, an answer (text or a function of
 * the live scene context) and, where it helps, the control to point at.
 * Adding a topic is a data edit: nothing else in the app needs to change.
 */

const plain = (value) =>
  String(value ?? '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

export const TOPICS = [
  {
    id: 'add-shape',
    title: 'Add a shape',
    short: 'Adding a shape',
    keywords: ['add', 'shape', 'cube', 'ball', 'sphere', 'cylinder', 'cone', 'plane', 'ring', 'new', 'object'],
    priority: 2,
    answer: (ctx) =>
      `Press one of the shape buttons in the left rail — Cube, Ball, Cylinder, Cone, Plane or Ring. It lands on the grid already selected with the Move gizmo attached.${
        ctx.count ? ` Your scene already has ${ctx.count} ${ctx.count === 1 ? 'object' : 'objects'}, so the new one goes beside them.` : ''
      }`,
    highlight: { selector: '[data-shape="cube"]', label: 'Add a shape' },
    followUps: ['shapes-list', 'move'],
  },
  {
    id: 'shapes-list',
    title: 'The six shapes',
    short: 'What the six shapes are for',
    keywords: ['shapes', 'primitives', 'kinds', 'which', 'cube', 'ball', 'cylinder', 'cone', 'plane', 'ring'],
    answer:
      'Cube for boxes and bodies, Ball for heads and eyes, Cylinder for limbs and cups, Cone for hats and trees, Plane for ground and thin slabs, Ring for wheels and hoops. Every shape is a real mesh you can move, colour and keyframe.',
    highlight: { selector: '#shape-grid', label: 'Six shapes' },
    followUps: ['add-shape', 'ideas'],
  },
  {
    id: 'move',
    title: 'Move a shape',
    short: 'Moving things',
    keywords: ['move', 'drag', 'arrow', 'position', 'place', 'gizmo', 'translate', 'up', 'down'],
    priority: 2,
    answer: (ctx) =>
      ctx.sel
        ? `${ctx.sel.name} is selected. With Move active (press 1), drag the red, green or blue arrow — green is up. If you cannot see the arrows, click the shape once to select it.`
        : 'Click a shape first so it gets the gizmo, then drag the red, green or blue arrow. Green is up. Press 1 if you are in Rotate or Scale mode.',
    highlight: { selector: '[data-tool="move"]', label: 'Move' },
    followUps: ['rotate', 'select'],
  },
  {
    id: 'rotate',
    title: 'Rotate a shape',
    short: 'Turning things',
    keywords: ['rotate', 'turn', 'spin', 'angle', 'orientation'],
    answer:
      'Press 2 or choose Rotate, then drag one of the three rings: red turns around X, green around Y, blue around Z. Hold a ring and move slowly — the shape snaps to whole degrees as you drag.',
    highlight: { selector: '[data-tool="rotate"]', label: 'Rotate' },
    followUps: ['move', 'scale'],
  },
  {
    id: 'scale',
    title: 'Scale a shape',
    short: 'Making things bigger or smaller',
    keywords: ['scale', 'size', 'bigger', 'smaller', 'stretch', 'shrink', 'resize'],
    answer:
      'Press 3 or choose Scale and drag a handle. The middle handles stretch one axis, the corner ones stretch all three, which is how you make a ball into an egg.',
    highlight: { selector: '[data-tool="scale"]', label: 'Scale' },
    followUps: ['move', 'rotate'],
  },
  {
    id: 'placement',
    title: 'Exact position, rotation and scale',
    short: 'Typing exact numbers',
    keywords: ['exact', 'number', 'numbers', 'type', 'precise', 'value', 'placement', 'position', 'coordinate', 'degrees', 'snap', 'grid snap', 'nudge'],
    answer: (ctx) =>
      ctx.sel
        ? `Select ${ctx.sel.name}, open Shape & colour and look at the top: Placement has a box per axis for Position, Rotation and Scale. Type a value and press Enter. ↑ and ↓ nudge by 0.1 (1 degree, 0.05 of size) and Grid snap rounds to half squares, 15 degrees and tenths — for typed values, nudges and gizmo drags alike.`
        : 'Select a shape, open Shape & colour, and use the Placement boxes at the top to type Position, Rotation and Scale per axis. ↑ and ↓ nudge a value, and Grid snap rounds to the grid — for typed values, nudges and gizmo drags alike.',
    open: 'look',
    highlight: { selector: '[data-snap]', label: 'Placement' },
    followUps: ['move', 'rotate'],
  },
  {
    id: 'orbit',
    title: 'Look around the scene',
    short: 'Orbiting and zooming',
    keywords: ['look', 'orbit', 'camera', 'zoom', 'pan', 'view', 'around', 'angle', 'scroll'],
    answer:
      'Drag empty space to orbit around the scene, scroll to zoom, and right-drag to pan. Press F to frame the selection — or everything, when nothing is selected.',
    highlight: { selector: '#viewport', label: 'Drag to orbit' },
    followUps: ['frame', 'select'],
  },
  {
    id: 'select',
    title: 'Select a shape',
    short: 'Selecting',
    keywords: ['select', 'click', 'choose', 'pick', 'shift', 'deselect', 'selection'],
    answer: (ctx) =>
      `Click a shape and it gets a lime box plus the gizmo. Shift-click adds another shape to the selection.${
        ctx.selCount > 1 ? ` You have ${ctx.selCount} selected right now.` : ''
      } Click empty space or press Esc to deselect.`,
    highlight: { selector: '#viewport', label: 'Click a shape' },
    followUps: ['move', 'group'],
  },
  {
    id: 'colour',
    title: 'Shape and colour',
    short: 'Colouring a shape',
    keywords: ['colour', 'color', 'material', 'swatch', 'metal', 'matte', 'shiny', 'reflect', 'transparent', 'see-through', 'opacity'],
    priority: 2,
    answer: (ctx) =>
      ctx.sel
        ? `Select ${ctx.sel.name}, open Shape & colour in the rail, then pick a swatch or use the colour well. Metal makes it reflective, Matte removes the shine, and See-through fades it.`
        : 'Select a shape, open Shape & colour in the left rail, then pick a swatch or the colour well. Metal adds reflection, Matte removes it, See-through changes opacity.',
    open: 'look',
    highlight: { selector: '[data-action="toggle-look"]', label: 'Shape & colour' },
    followUps: ['modifiers', 'select'],
  },
  {
    id: 'paint-mode',
    title: 'Paint on a shape',
    short: 'Painting colour onto a shape',
    keywords: ['paint', 'painting', 'brush', 'dab', 'colour on', 'color on', 'hand paint', 'splotch', 'stripe'],
    priority: 2,
    answer: (ctx) =>
      ctx.sel
        ? `Select ${ctx.sel.name} on its own, open Modifiers and press Paint mode, choose a colour, then drag across the surface. The brush ring shows where the colour lands and Esc stops painting. A whole stroke is one Ctrl+Z step, and Clear paint wipes the shape back to its own colour.`
        : 'Select one shape, open Modifiers and press Paint mode, pick a colour and drag across the surface. Esc stops painting, Clear paint wipes it back, and a whole stroke undoes in one step. Groups cannot be painted — select a shape inside one.',
    open: 'mods',
    highlight: { selector: '[data-action="toggle-mods"]', label: 'Modifiers' },
    followUps: ['colour', 'modifiers'],
  },
  {
    id: 'duplicate',
    title: 'Duplicate a shape',
    short: 'Copying a shape',
    keywords: ['duplicate', 'copy', 'clone', 'again', 'another'],
    answer: 'Press D, or the Duplicate row in the rail. The copy lands slightly offset and becomes the selection, so you can drag it straight away.',
    highlight: { selector: '[data-action="duplicate"]', label: 'Duplicate' },
    followUps: ['modifiers', 'move'],
  },
  {
    id: 'group',
    title: 'Group shapes',
    short: 'Grouping',
    keywords: ['group', 'combine', 'together', 'unit', 'merge'],
    answer:
      'Select two or more shapes, then press G or the Group row. The group gets one gizmo and moves, rotates and scales as a unit. Select shapes inside it by clicking them, and Ctrl+Z undoes the grouping.',
    highlight: { selector: '[data-action="group"]', label: 'Group' },
    followUps: ['select', 'duplicate'],
  },
  {
    id: 'delete',
    title: 'Delete a shape',
    short: 'Deleting',
    keywords: ['delete', 'remove', 'trash', 'bin', 'erase', 'get rid'],
    answer: 'Select it and press Delete, or use the Delete row in the rail. Ctrl+Z brings it back — undo keeps the whole shape, colours and keyframes included.',
    highlight: { selector: '[data-action="delete"]', label: 'Delete' },
    followUps: ['undo', 'select'],
  },
  {
    id: 'undo',
    title: 'Undo and redo',
    short: 'Undo',
    keywords: ['undo', 'redo', 'mistake', 'back', 'history', 'ctrl'],
    priority: 2,
    answer: (ctx) =>
      `Ctrl+Z undoes one step and Ctrl+Y redoes it. A whole drag or slider move counts as one step, and so do lighting changes, keyframe edits and file loads.${
        ctx.canUndo ? ' There is something to undo right now.' : ' Nothing is waiting to be undone at the moment.'
      }`,
    highlight: { selector: '[data-action="undo"]', label: 'Undo' },
    followUps: ['delete', 'save'],
  },
  {
    id: 'frame',
    title: 'Frame the view',
    short: 'Framing',
    keywords: ['frame', 'fit', 'centre', 'center', 'focus', 'lost', 'missing', 'offscreen'],
    answer:
      'Press F to frame the selection, or use the frame icon at the left of the top bar to fit everything. If a shape seems to have vanished, frame everything — it is usually just off screen.',
    highlight: { selector: '[data-action="frame-all"]', label: 'Frame all' },
    followUps: ['orbit', 'errors'],
  },
  {
    id: 'lighting',
    title: 'Scene lighting',
    short: 'Lighting the scene',
    keywords: ['light', 'lighting', 'key', 'fill', 'shadow', 'softness', 'bright', 'dark', 'studio'],
    priority: 2,
    answer:
      'Open Scene light in the rail. The key light makes the highlights, the fill keeps the shadow side from going black, and softness fades the contact shadow. Every slider move is undoable.',
    open: 'light',
    highlight: { selector: '[data-action="toggle-light"]', label: 'Scene light' },
    followUps: ['colour', 'png'],
  },
  {
    id: 'keyframes',
    title: 'Keyframes',
    short: 'Animating with keyframes',
    keywords: ['keyframe', 'key', 'animate', 'animation', 'timeline', 'frame', 'pose', 'motion', 'preset', 'spin', 'pulse', 'jump', 'wobble', 'float'],
    priority: 2,
    answer: (ctx) =>
      `Select a shape, put the playhead where you want a pose (click the ruler, or use , and .), then press K or Add keyframe. Two keys make movement; three make a bounce. Faster still: the Motion chips under the ruler (Spin, Pulse, Jump, Wobble, Float) write a whole animation in one click, and Ctrl+Z takes it away.${
        ctx.hasKeys ? ` Your scene has ${ctx.keyTotal} keyframe${ctx.keyTotal === 1 ? '' : 's'} so far.` : ''
      }`,
    highlight: { selector: '[data-action="add-keyframe"]', label: 'Add keyframe' },
    followUps: ['easing', 'play'],
  },
  {
    id: 'easing',
    title: 'Easing curves',
    short: 'Easing',
    keywords: ['easing', 'ease', 'curve', 'spring', 'bounce', 'linear', 'timing'],
    priority: 2,
    answer:
      'Easing shapes the stretch that leaves a key. Linear is constant speed, Ease in-out starts and ends slowly, Spring overshoots and settles, Bounce lands with a bounce. Click a diamond to select that key, then choose a curve in the Easing menu; with no key selected you are setting the default for new ones.',
    highlight: { selector: '#easing', label: 'Easing' },
    followUps: ['edit-keyframe', 'keyframes'],
  },
  {
    id: 'edit-keyframe',
    title: 'Edit a keyframe',
    short: 'Retiming and deleting keys',
    keywords: ['retime', 'edit', 'diamond', 'drag', 'delete', 'remove', 'keyframe', 'timing'],
    answer:
      'Click a diamond on the ruler to jump to it and select it. Drag the diamond sideways to retime the key, or press the bin icon next to Add keyframe to delete it. Both are single undo steps.',
    highlight: { selector: '[data-action="add-keyframe"]', label: 'Keyframes' },
    followUps: ['easing', 'undo'],
  },
  {
    id: 'play',
    title: 'Play the animation',
    short: 'Playing it back',
    keywords: ['play', 'pause', 'space', 'loop', 'preview', 'watch', 'run'],
    answer: (ctx) =>
      `Press Space or the play button in the timeline. Playback runs at 24fps and loops at frame ${ctx.frames}.${
        ctx.hasKeys ? '' : ' Play stays disabled until the scene has at least one keyframe.'
      }`,
    highlight: { selector: '[data-action="play"]', label: 'Play' },
    followUps: ['keyframes', 'gif'],
  },
  {
    id: 'gif',
    title: 'Export a GIF',
    short: 'GIF export',
    keywords: ['gif', 'animated', 'loop', 'export', 'share', 'download'],
    answer: (ctx) =>
      `Press GIF in the top bar. It renders frames 1 to your last keyframe at 12fps, 480px wide, and saves a looping GIF.${
        ctx.hasKeys ? '' : ' Add a couple of keyframes first — a still scene makes a one-frame GIF, so the button needs animation.'
      }`,
    highlight: { selector: '[data-action="export-gif"]', label: 'GIF' },
    followUps: ['png', 'keyframes'],
  },
  {
    id: 'png',
    title: 'Export a PNG',
    short: 'PNG stills',
    keywords: ['png', 'image', 'picture', 'still', 'screenshot', 'photo', 'render'],
    answer:
      'Press PNG in the top bar. It renders the current frame at double resolution and paints the stage background into the file, so the picture is never transparent. The camera angle is exactly what you see.',
    highlight: { selector: '[data-action="export-png"]', label: 'PNG' },
    followUps: ['gif', 'save'],
  },
  {
    id: 'save',
    title: 'Save and open projects',
    short: 'Project files',
    keywords: ['save', 'open', 'project', 'file', 'json', 'load', 'backup'],
    answer:
      'Save writes a small JSON file with every shape, colour, keyframe, easing curve, modifier and light setting. Open reads it back and starts with nothing selected. Both buttons sit beside each other in the top bar.',
    highlight: { selector: '[data-action="save-project"]', label: 'Save' },
    followUps: ['png', 'undo'],
  },
  {
    id: 'modifiers',
    title: 'Modifiers',
    short: 'Smooth, Round, Mirror, Circular',
    keywords: ['modifier', 'modifiers', 'smooth', 'round', 'corners', 'bend', 'twist', 'mirror', 'circular', 'copies', 'repeat', 'array', 'ring'],
    priority: 2,
    answer:
      'Open Modifiers in the rail. Smooth rounds hard edges and adds curve detail, Round corners shapes a cube from 0 to 80%, Bend leans the shape over and Twist turns its top, Mirror adds a flipped copy, and Circular copies spaces six copies around a ring. Smooth, Round, Bend and Twist need a single shape — a group has no surface of its own, but Mirror and Circular work on groups.',
    open: 'mods',
    highlight: { selector: '[data-action="toggle-mods"]', label: 'Modifiers' },
    followUps: ['colour', 'duplicate'],
  },
  {
    id: 'bounce',
    title: 'Make something bounce',
    short: 'The bouncing-ball recipe',
    keywords: ['bounce', 'bouncing', 'hop', 'ball', 'landing', 'gravity'],
    priority: 1,
    answer:
      'Select the shape, key it on the floor at frame 1, jump to frame 40, lift it with the green arrow and press K, then go to frame 80, drop it back and press K again. Set the first key to Spring or Bounce in the Easing menu and press Space. In a hurry, select the shape and press Jump in the Motion chips — that hop is written for you.',
    highlight: { selector: '[data-action="add-keyframe"]', label: 'Keyframe' },
    followUps: ['easing', 'play'],
  },
  {
    id: 'lessons',
    title: 'Guided lessons',
    short: 'How the lessons work',
    keywords: ['lesson', 'lessons', 'guided', 'badge', 'progress', 'skip', 'learn', 'tutorial', 'step'],
    answer:
      'Six lessons live in the right panel. Each step has a picture, a hint and a real check, so it ticks itself off when you actually do the thing. You can go back, skip a step, or restart a lesson; badges are saved in this browser.',
    highlight: { selector: '#tab-lessons', label: 'Lessons tab' },
    followUps: ['free-mode', 'next-step'],
  },
  {
    id: 'free-mode',
    title: 'Free create mode',
    short: 'Guided versus free',
    keywords: ['free', 'create', 'sandbox', 'guided', 'mode', 'switch'],
    answer:
      'The switch in the top bar flips between Guided and Free create. Free create hides the spotlight and steps and gives you a sandbox with tips; switching back resumes the lesson exactly where you left it.',
    highlight: { selector: '[data-mode="free"]', label: 'Free create' },
    followUps: ['lessons'],
  },
  {
    id: 'next-step',
    title: 'What to do next',
    short: 'Next step',
    keywords: ['next', 'now', 'stuck', 'continue', 'do'],
    priority: 1,
    answer: (ctx) => {
      if (ctx.lesson && !ctx.lesson.complete) {
        const step = ctx.lesson.stepTitle ? `“${ctx.lesson.stepTitle}”` : 'the next step';
        const more = plain(ctx.lesson.stepText);
        return `You are on step ${ctx.lesson.stepIndex + 1} of ${ctx.lesson.stepCount} in ${ctx.lesson.title}: ${step}. ${more}${
          ctx.lesson.hint ? ` Tip: ${plain(ctx.lesson.hint)}` : ''
        }`;
      }
      if (ctx.lesson?.complete) return `${ctx.lesson.title} is finished — the badge is yours. Pick another lesson in the panel, or switch to Free create and build something of your own.`;
      return 'No lesson is open. Choose one in the Lessons tab, or ask me for ideas and I will suggest something to build.';
    },
    highlight: { selector: '#tab-lessons', label: 'Lessons tab' },
    followUps: ['ideas', 'lessons'],
  },
  {
    id: 'what-selected',
    title: 'What is selected',
    short: 'The current selection',
    keywords: ['selected', 'selection', 'current', 'this', 'how many', 'count', 'scene'],
    priority: 3,
    answer: (ctx) => {
      if (!ctx.sel) {
        return ctx.count
          ? `Nothing is selected. The scene has ${ctx.count} object${ctx.count === 1 ? '' : 's'} — click one to select it.`
          : 'The scene is empty. Add a shape from the left rail and it will be selected automatically.';
      }
      const bits = [`${ctx.sel.name} is selected — a ${ctx.sel.label}`];
      if (ctx.sel.isGroup) bits.push(`holding ${ctx.sel.children} shape${ctx.sel.children === 1 ? '' : 's'}`);
      bits.push(`at frame ${ctx.frame}`);
      if (ctx.sel.keys) bits.push(`with ${ctx.sel.keys} keyframe${ctx.sel.keys === 1 ? '' : 's'}`);
      if (ctx.sel.isGroup) bits.push('groups can be moved, mirrored and repeated, but not smoothed or rounded');
      return `${bits.join(', ')}.`;
    },
    highlight: { selector: '#viewport', label: 'Selection' },
    followUps: ['move', 'colour'],
  },
  {
    id: 'ideas',
    title: 'What to make',
    short: 'Something to build',
    keywords: ['ideas', 'idea', 'inspiration', 'build', 'beginner', 'example', 'suggest'],
    answer:
      'Three starters that look good in a minute: a character from a ball head, cylinder body and cone hat; a ring of six cones around a cube made with Circular copies; or a single ball with a Spring bounce and a warm key light, exported as a GIF.',
    highlight: { selector: '#shape-grid', label: 'Shapes' },
    followUps: ['bounce', 'modifiers'],
  },
  {
    id: 'shortcuts',
    title: 'Keyboard shortcuts',
    short: 'Shortcuts',
    keywords: ['shortcut', 'shortcuts', 'keyboard', 'keys', 'hotkey', 'bindings'],
    answer:
      '1/2/3 move, rotate and scale; D duplicates; G groups; Delete removes; F frames; K adds a keyframe; Space plays; , and . step frames; Ctrl+Z and Ctrl+Y undo and redo; Esc deselects. These are this app’s own bindings, not borrowed from another 3D package.',
    highlight: { selector: '.vp-hint', label: 'Viewport hints' },
    followUps: ['keyframes', 'undo'],
  },
  {
    id: 'errors',
    title: 'When something looks wrong',
    short: 'Troubleshooting',
    keywords: ['wrong', 'broken', 'blank', 'black', 'empty', 'nothing', 'invisible', 'webgl', 'error', 'crash', 'not working', 'slow', 'lag'],
    priority: 3,
    answer:
      'If the stage looks empty, press F to frame everything — a shape may just be off screen. If the page itself will not start 3D, the browser needs WebGL 2 with hardware acceleration on. If it feels slow, fewer shapes and fewer shadow-casting lights help.',
    highlight: { selector: '[data-action="frame-all"]', label: 'Frame all' },
    followUps: ['frame', 'lighting'],
  },
  {
    id: 'where-files',
    title: 'Where files go',
    short: 'Finding your exports',
    keywords: ['where', 'download', 'downloads', 'folder', 'saved', 'find', 'file'],
    answer:
      'PNG, GIF and the project JSON all go wherever this browser sends downloads — usually the Downloads folder on this computer. The app never uploads them: everything is rendered and written locally.',
    highlight: { selector: '[data-action="export-png"]', label: 'Exports' },
    followUps: ['save', 'gif'],
  },
  {
    id: 'how-it-works',
    title: 'How this assistant works',
    short: 'About me',
    keywords: ['assistant', 'ai', 'model', 'claude', 'chatgpt', 'api', 'key', 'privacy', 'offline', 'internet', 'data'],
    priority: 2,
    answer:
      'I am two things in one panel. Without a key I am the built-in guide: a knowledge base plus a live read of your scene, matched in the page. Add your own API key under Key settings and I can also build: type “make an apple”, I answer with a structured plan, you review it and press Apply — and Ctrl+Z undoes it. The key is saved in this browser only and sent straight to Gemini, Claude or OpenAI, whichever you pick — never to Light Blend.',
    highlight: null,
    followUps: ['shortcuts', 'lessons'],
  },
  {
    id: 'greeting',
    title: 'Hello',
    short: 'Say hello',
    keywords: ['hi', 'hello', 'hey', 'yo', 'help', 'start', 'first', 'new', 'welcome'],
    priority: 1,
    answer: (ctx) => {
      const where = ctx.lesson && !ctx.lesson.complete
        ? `You are on step ${ctx.lesson.stepIndex + 1} of ${ctx.lesson.title}.`
        : ctx.count
          ? `You have ${ctx.count} object${ctx.count === 1 ? '' : 's'} in the scene.`
          : 'The scene is empty, which is a fine place to start.';
      return `Hello — I am Ray, the guide built into this page. ${where} Ask me how to do something, or open Key settings to build from a sentence.`;
    },
    highlight: null,
    followUps: ['add-shape', 'next-step', 'ideas'],
  },
];

export const TOPIC_BY_ID = new Map(TOPICS.map((topic) => [topic.id, topic]));

export function topicText(topic) {
  return `${topic.title} ${topic.keywords.join(' ')} ${plain(typeof topic.answer === 'string' ? topic.answer : '')}`.toLowerCase();
}
