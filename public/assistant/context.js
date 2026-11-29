/**
 * A small, honest snapshot of what the student is looking at right now.
 * Every answer is built from this, so the assistant can say "Cube 1 is
 * selected" instead of giving generic instructions.
 */
import { store } from '../engine/store.js';
import { allNodes } from '../engine/scene.js';
import { canUndo, canRedo } from '../engine/history.js';
import { isPlaying } from '../engine/animation.js';
import { getLesson } from '../lessons/loader.js';
import { lessonState } from '../lessons/progress.js';
import { EASINGS } from '../engine/easing.js';

const TYPE_LABELS = {
  cube: 'cube',
  ball: 'ball',
  cylinder: 'cylinder',
  cone: 'cone',
  plane: 'plane',
  ring: 'ring',
  group: 'group',
};

export function readContext() {
  const nodes = allNodes();
  const selected = store.state.selection
    .map((id) => nodes.find((node) => node.id === id))
    .filter(Boolean);

  const keys = nodes.reduce((total, node) => total + (node.keys?.length ?? 0), 0);
  const first = selected[0] ?? null;

  const lesson = store.state.activeLesson ? getLesson(store.state.activeLesson) : null;
  const progress = lesson ? lessonState(lesson.id) : null;
  const step =
    lesson && progress && progress.step < lesson.steps.length ? lesson.steps[progress.step] : null;

  return {
    // top-level objects only: shapes inside a group belong to that group
    count: store.state.objects.length,
    sel: first
      ? {
          name: first.name,
          type: first.type,
          label: TYPE_LABELS[first.type] ?? first.type,
          isGroup: first.type === 'group',
          children: first.children?.length ?? 0,
          keys: first.keys?.length ?? 0,
          smooth: !!first.smooth,
          round: Number(first.round) || 0,
          color: first.color,
        }
      : null,
    selCount: selected.length,
    frame: store.state.frame,
    frames: store.state.frames,
    keyTotal: keys,
    hasKeys: keys > 0,
    playing: isPlaying(),
    easing: store.state.easing,
    easingLabel: (EASINGS[store.state.easing] ?? EASINGS.linear).label,
    mode: store.state.mode,
    slices: { look: store.state.lookOpen, light: store.state.lightOpen, mods: store.state.modsOpen },
    theme: store.state.theme,
    canUndo: canUndo(),
    canRedo: canRedo(),
    lesson: lesson
      ? {
          id: lesson.id,
          number: lesson.number,
          title: lesson.title,
          stepIndex: progress.step,
          stepCount: lesson.steps.length,
          stepTitle: step?.title ?? null,
          stepText: step?.text ?? null,
          hint: step?.hint ?? null,
          complete: progress.step >= lesson.steps.length,
        }
      : null,
  };
}

/** One short line under the assistant title, so the context is visible. */
export function describeContext(ctx) {
  const bits = [];
  if (!ctx.count) bits.push('empty scene');
  else bits.push(`${ctx.count} ${ctx.count === 1 ? 'object' : 'objects'}`);
  if (ctx.selCount > 1) bits.push(`${ctx.selCount} selected`);
  else if (ctx.sel) bits.push(`${ctx.sel.name} selected`);
  if (ctx.lesson && !ctx.lesson.complete) bits.push(`lesson ${ctx.lesson.stepIndex + 1}/${ctx.lesson.stepCount}`);
  else if (ctx.mode === 'free') bits.push('free create');
  if (ctx.hasKeys) bits.push(`${ctx.keyTotal} key${ctx.keyTotal === 1 ? '' : 's'}`);
  return bits.join(' · ');
}
