/**
 * Lesson loading. Lessons are plain JSON: adding a new one means editing
 * lessons/lessons.json, never touching code.
 */
let cache = null;

export async function loadLessons() {
  if (cache) return cache;

  const response = await fetch(new URL('./lessons.json', import.meta.url), { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`The lesson file could not be loaded (${response.status}).`);
  }
  const data = await response.json();
  if (!data || !Array.isArray(data.lessons) || !data.lessons.length) {
    throw new Error('The lesson file does not contain any lessons.');
  }

  cache = data;
  return data;
}

export function getLessons() {
  return cache?.lessons ?? [];
}

export function getLesson(id) {
  return (cache?.lessons ?? []).find((lesson) => lesson.id === id) ?? null;
}
