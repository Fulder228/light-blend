/**
 * Lesson step checks.
 *
 * Each check is a small JSON description evaluated against live scene state.
 * `count` checks are relative to the scene as it was when the lesson started
 * (the baseline), so a lesson still asks for a *new* shape even if the student
 * already has a few from an earlier lesson.
 */
import { store } from './store.js';
import { allNodes, findEntry } from './scene.js';

function matches(node, shape) {
  return !shape || node.type === shape;
}

function within(value, check) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  if (check.min !== undefined && value < check.min) return false;
  if (check.max !== undefined && value > check.max) return false;
  if (check.equals !== undefined && value !== check.equals) return false;
  return true;
}

function selectedNodes(check, ctx) {
  if (check.shape) {
    return allNodes().filter((node) => node.type === check.shape);
  }
  const ids = ctx.ids ?? store.state.selection;
  return ids.map((id) => findEntry(id)?.node).filter(Boolean);
}

export function evaluate(check, ctx = {}) {
  if (!check) return false;

  switch (check.type) {
    case 'always':
      return true;

    case 'manual':
      return false;

    case 'count': {
      const current = allNodes().filter((node) => matches(node, check.shape)).length;
      const baseline = ctx.baseline?.[check.shape] ?? 0;
      return current - baseline >= (check.min ?? 1);
    }

    case 'selected': {
      if (!store.state.selection.length) return false;
      return selectedNodes(check, ctx).length > 0;
    }

    case 'material':
      return selectedNodes(check, ctx).some((node) => {
        const value = node[check.field];
        if (typeof value === 'string' && check.equals !== undefined) {
          return value.toLowerCase() === String(check.equals).toLowerCase();
        }
        return within(value, check);
      });

    case 'position':
      return selectedNodes(check, ctx).some((node) => within(node.position[check.axis ?? 1], check));

    case 'moved':
      return selectedNodes(check, ctx).some((node) => {
        const origin = node.origin || [0, 0, 0];
        const distance = Math.hypot(
          node.position[0] - origin[0],
          node.position[1] - origin[1],
          node.position[2] - origin[2]
        );
        return distance >= (check.min ?? 0.4);
      });

    case 'scale':
      return selectedNodes(check, ctx).some((node) =>
        node.scale.some((value) => within(value, check))
      );

    case 'tool':
      return store.state.tool === check.is;

    case 'frame':
      return store.state.frame >= (check.min ?? 1);

    case 'keys':
      return allNodes().some((node) => (node.keys?.length ?? 0) >= (check.min ?? 1));

    case 'light':
      return within(store.state.lighting[check.field], check);

    case 'group':
      return allNodes().some(
        (node) => node.type === 'group' && (node.children?.length ?? 0) >= (check.min ?? 2)
      );

    case 'panel':
      return check.is === 'light' ? store.state.lightOpen === true : store.state.lookOpen === true;

    case 'flag':
      return !!store.state.signals[check.name];

    case 'all':
      return (check.checks || []).every((entry) => evaluate(entry, ctx));

    case 'any':
      return (check.checks || []).some((entry) => evaluate(entry, ctx));

    default:
      return false;
  }
}
