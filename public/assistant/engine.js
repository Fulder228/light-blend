/**
 * Intent matching for the assistant.
 *
 * Two passes: match a known topic from the student's words, and when nothing
 * is confident, search every topic's text and offer the closest answers as the
 * FAQ fallback. No network, no key, no hidden state.
 */
import { TOPICS, TOPIC_BY_ID, topicText } from './knowledge.js';

const STOP = new Set([
  'a', 'an', 'the', 'is', 'are', 'am', 'be', 'do', 'does', 'did', 'how', 'what', 'why',
  'when', 'where', 'which', 'who', 'to', 'for', 'of', 'in', 'on', 'at', 'with', 'and',
  'or', 'if', 'it', 'its', 'my', 'me', 'i', 'you', 'your', 'this', 'that', 'these',
  'those', 'can', 'could', 'should', 'would', 'please', 'there', 'here', 'about',
  'from', 'have', 'has', 'some', 'any', 'so', 'but', 'not', 'just', 'really', 'now',
]);

export function tokenize(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((word) => word.length > 1 && !STOP.has(word));
}

/* Some keywords are two words ("not working"). Matching works on single
   tokens, so split them once per topic instead of never matching at all. */
const KEYWORDS = new WeakMap();

function keywordsOf(topic) {
  let list = KEYWORDS.get(topic);
  if (!list) {
    list = [...new Set(topic.keywords.flatMap((keyword) => tokenize(keyword)))];
    KEYWORDS.set(topic, list);
  }
  return list;
}

function matchToken(token, keyword) {
  if (token === keyword) return 3;
  if (keyword.length >= 4 && token.length >= 3) {
    if (token.startsWith(keyword) || keyword.startsWith(token)) return 2;
  }
  return 0;
}

function scoreTopic(topic, words) {
  let score = 0;
  const titleWords = tokenize(topic.title);
  const keywords = keywordsOf(topic);

  words.forEach((word) => {
    let best = 0;
    keywords.forEach((keyword) => {
      best = Math.max(best, matchToken(word, keyword));
    });
    if (titleWords.includes(word)) best = Math.max(best, 1);
    score += best;
  });

  return score;
}

function rankTopics(words) {
  return TOPICS.map((topic) => ({ topic, score: scoreTopic(topic, words) })).sort(
    (a, b) => b.score - a.score || (b.topic.priority ?? 0) - (a.topic.priority ?? 0)
  );
}

function compose(topic, ctx) {
  const answer = typeof topic.answer === 'function' ? topic.answer(ctx) : topic.answer;
  return {
    id: topic.id,
    title: topic.title,
    text: answer,
    highlight: topic.highlight ?? null,
    open: topic.open ?? null,
    followUps: (topic.followUps ?? [])
      .map((id) => TOPIC_BY_ID.get(id))
      .filter(Boolean)
      .map((item) => ({ id: item.id, label: item.short ?? item.title })),
    related: [],
  };
}

/** Ask one known topic directly (quick questions, "Show me" buttons). */
export function answerTopic(id, ctx) {
  const topic = TOPIC_BY_ID.get(id);
  if (!topic) return answerQuestion(id, ctx);
  return compose(topic, ctx);
}

export function answerQuestion(text, ctx) {
  const words = tokenize(text);

  if (!words.length) {
    return {
      id: 'empty',
      text: 'Ask me how to do something in this workspace — “how do I colour this”, “where are my keys”, “why is the stage empty”.',
      followUps: [],
      related: [],
      highlight: null,
    };
  }

  const ranked = rankTopics(words);
  const best = ranked[0];

  if (best && best.score >= 3) return compose(best.topic, ctx);

  return faqFallback(words, ranked);
}

/** Nothing matched confidently: say so, then offer the closest notes if any. */
function faqFallback(words, ranked) {
  const scored = ranked
    .map(({ topic }) => {
      const doc = new Set(tokenize(topicText(topic)));
      const hits = words.filter((word) => doc.has(word)).length;
      return { topic, hits };
    })
    .sort((a, b) => b.hits - a.hits || (b.topic.priority ?? 0) - (a.topic.priority ?? 0));

  const matched = scored.filter((item) => item.hits > 0);
  const related = matched
    .slice(0, 3)
    .map(({ topic }) => ({ id: topic.id, label: topic.short ?? topic.title }));

  return {
    id: 'faq',
    text: matched.length
      ? 'Nothing matched that exactly. These notes come closest.'
      : 'Nothing matched that. I only know this workspace, so try one of the questions below — or ask about a tool by name, like “easing” or “mirror”.',
    followUps: [],
    related,
    highlight: null,
  };
}

/** Four questions that make sense for the scene as it is right now. */
export function quickQuestions(ctx) {
  const ids = [];
  const add = (id) => {
    if (TOPIC_BY_ID.has(id) && !ids.includes(id)) ids.push(id);
  };

  if (ctx.lesson && !ctx.lesson.complete) add('next-step');
  if (!ctx.count) {
    add('add-shape');
    add('orbit');
    add('ideas');
  }
  if (ctx.sel?.isGroup) {
    add('modifiers');
    add('move');
    add('duplicate');
  } else if (ctx.sel) {
    add('colour');
    add('modifiers');
    if (ctx.hasKeys) add('easing');
    else add('bounce');
  }
  if (ctx.hasKeys) {
    add('easing');
    add('gif');
    add('edit-keyframe');
  }
  add('shortcuts');
  add('ideas');
  add('lessons');

  return ids.slice(0, 4).map((id) => {
    const topic = TOPIC_BY_ID.get(id);
    return { id, label: topic.short ?? topic.title };
  });
}
