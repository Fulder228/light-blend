/**
 * Assistant panel: the built-in guide, plus an optional bring-your-own-key AI.
 *
 * Everything here runs in this page. The guide answers from a knowledge base
 * and the live scene. When the user saves their own key, a request can also go
 * straight from this browser to the provider they chose — the app never sees
 * it, and a returned plan is validated before the user can apply it.
 */
import { store } from '../engine/store.js';
import { readContext, describeContext } from '../assistant/context.js';
import { answerQuestion, answerTopic, quickQuestions } from '../assistant/engine.js';
import { AiError, PROVIDERS, PROVIDER_ORDER, requestPlan } from '../assistant/providers.js';
import { SYSTEM_PROMPT, UI_TARGETS, sceneSummary } from '../assistant/prompt.js';
import {
  applyPlan,
  describePlan,
  parseReply,
  PlanApplyError,
  PlanError,
  validateReply,
} from '../assistant/plan.js';
import { forgetAiKey, loadAiSettings, saveAiSettings } from '../assistant/settings.js';
import { flashSpotlight } from './spotlight.js';
import { toggleLibrary, toggleLight, toggleLook, toggleMods } from './actions.js';
import { toast } from './toast.js';

let root = null;
let logEl = null;
let inputEl = null;
let quickEl = null;
let contextEl = null;
let formEl = null;
let sendEl = null;
let fineprintEl = null;
let settingsEl = null;
let settingsToggle = null;
let providerEl = null;
let keyEl = null;
let modelEl = null;
let statusEl = null;
let consoleEl = null;
let noteEl = null;
let lastQuick = '';
let busy = false;

let settings = { provider: 'gemini', key: '', model: PROVIDERS.gemini.model };

const BUILD_PROMPTS = [
  { label: 'Make an apple', prompt: 'Make an apple' },
  { label: 'Bouncing ball scene', prompt: 'Create a bouncing ball scene' },
  { label: 'Table with a lamp', prompt: 'Add a wooden table with a lamp' },
  { label: 'Red shiny ball', prompt: 'Make the ball red and shiny' },
];

/* A request to build something, as opposed to a how-to question. Used only
   when there is no key, so a build request points at Key settings. */
const BUILD_REQUEST =
  /^(?:(?:please|can you|could you|would you|will you)\s+)*(?:make|create|build|generate|draw|design|add|model|put)\b/i;

const SUBSCRIPTIONS = [
  'scene:change',
  'selection:change',
  'lesson:change',
  'mode:change',
  'frame:change',
  'history:change',
  'lighting:change',
  'play:change',
  'animation:change',
  'look:change',
  'light:change',
  'mods:change',
];

export function mountAssistantPanel() {
  root = document.getElementById('assistant-root');
  if (!root || root.dataset.ready === 'true') return;
  root.dataset.ready = 'true';

  settings = loadAiSettings();

  root.innerHTML = `
    <header class="assistant__head">
      <div class="assistant__head-row">
        <p class="eyebrow">Assistant</p>
        <button class="assistant__key-btn" id="ai-settings-toggle" type="button"
          aria-expanded="false" aria-controls="ai-settings" title="Your own API key">
          <span class="assistant__key-dot" aria-hidden="true"></span>
          <span>Key</span>
        </button>
      </div>
      <h2 class="panel-title">Ask or build</h2>
      <p class="assistant__context" id="assistant-context">Reading the scene…</p>
    </header>

    <section class="ai-settings" id="ai-settings" hidden aria-label="Your own API key">
      <div class="ai-field">
        <label class="ai-field__label" for="ai-provider">Provider</label>
        <select class="select" id="ai-provider">
          ${PROVIDER_ORDER.map(
            (id) => `<option value="${id}">${PROVIDERS[id].label}</option>`
          ).join('')}
        </select>
      </div>
      <div class="ai-field">
        <label class="ai-field__label" for="ai-key">API key</label>
        <input class="text-input" id="ai-key" type="password" autocomplete="off"
          spellcheck="false" placeholder="Paste your key" />
      </div>
      <div class="ai-field">
        <label class="ai-field__label" for="ai-model">Model</label>
        <input class="text-input" id="ai-model" type="text" autocomplete="off" spellcheck="false" />
      </div>
      <p class="ai-settings__note" id="ai-note"></p>
      <div class="ai-settings__actions">
        <button class="btn btn--sm btn--accent" type="button" data-ai="save">Save key</button>
        <button class="btn btn--sm btn--quiet" type="button" data-ai="forget">Forget</button>
      </div>
      <p class="ai-settings__status" id="ai-status" role="status"></p>
      <a class="ai-settings__link" id="ai-console" href="#" target="_blank" rel="noopener noreferrer"></a>
    </section>

    <div class="assistant__log" id="assistant-log" role="log" aria-live="polite" aria-label="Conversation"></div>

    <div class="assistant__quick" id="assistant-quick" role="group" aria-label="Suggested requests"></div>

    <form class="assistant__composer" id="assistant-form">
      <label class="sr-only" for="assistant-input">Your request or question</label>
      <input class="assistant__input" id="assistant-input" type="text" name="request"
        placeholder="Ask how to do something…" autocomplete="off" enterkeyhint="send" />
      <button class="btn btn--sm btn--accent assistant__send" type="submit">Send</button>
    </form>
    <p class="assistant__fineprint" id="assistant-fineprint"></p>
  `;

  logEl = root.querySelector('#assistant-log');
  quickEl = root.querySelector('#assistant-quick');
  contextEl = root.querySelector('#assistant-context');
  inputEl = root.querySelector('#assistant-input');
  formEl = root.querySelector('#assistant-form');
  sendEl = root.querySelector('.assistant__send');
  fineprintEl = root.querySelector('#assistant-fineprint');
  settingsEl = root.querySelector('#ai-settings');
  settingsToggle = root.querySelector('#ai-settings-toggle');
  providerEl = root.querySelector('#ai-provider');
  keyEl = root.querySelector('#ai-key');
  modelEl = root.querySelector('#ai-model');
  statusEl = root.querySelector('#ai-status');
  consoleEl = root.querySelector('#ai-console');
  noteEl = root.querySelector('#ai-note');

  formEl.addEventListener('submit', (event) => {
    event.preventDefault();
    ask(inputEl.value);
  });

  logEl.addEventListener('click', (event) => {
    const follow = event.target.closest('[data-follow]');
    if (follow) {
      askTopic(follow.dataset.follow, follow.textContent.trim());
      return;
    }
    const show = event.target.closest('[data-show]');
    if (show) {
      showTopic(show.dataset.show);
      return;
    }
    const again = event.target.closest('[data-highlight]');
    if (again) {
      highlightTool(again.dataset.highlight);
      return;
    }
    const openKey = event.target.closest('[data-open-key]');
    if (openKey) setSettingsOpen(true);
  });

  quickEl.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-quick], [data-prompt]');
    if (!chip) return;
    if (chip.dataset.prompt) ask(chip.dataset.prompt);
    else askTopic(chip.dataset.quick, chip.textContent.trim());
  });

  wireSettings();

  const ctx = readContext();
  pushBot(answerTopic('greeting', ctx), { followUps: false });

  SUBSCRIPTIONS.forEach((event) => store.on(event, refresh));
  refresh();
}

/* --- settings ------------------------------------------------------------- */

function wireSettings() {
  providerEl.value = settings.provider;
  modelEl.value = settings.model;
  updateProviderCopy(settings.provider);

  settingsToggle.addEventListener('click', () => setSettingsOpen(settingsEl.hidden));

  providerEl.addEventListener('change', () => {
    const provider = providerEl.value;
    const defaults = Object.values(PROVIDERS).map((item) => item.model);
    if (!modelEl.value.trim() || defaults.includes(modelEl.value.trim())) {
      modelEl.value = PROVIDERS[provider].model;
    }
    // A key belongs to one provider; never carry it over to another by accident.
    keyEl.value = provider === settings.provider ? settings.key : '';
    statusEl.textContent = '';
    updateProviderCopy(provider);
  });

  root.querySelector('[data-ai="save"]').addEventListener('click', () => {
    const result = saveAiSettings({
      provider: providerEl.value,
      key: keyEl.value,
      model: modelEl.value,
    });
    if (!result.ok) {
      statusEl.textContent = result.error;
      return;
    }
    settings = result.settings;
    statusEl.textContent = `Saved. Requests go to ${PROVIDERS[settings.provider].label}.`;
    syncFineprint();
    refresh();
  });

  root.querySelector('[data-ai="forget"]').addEventListener('click', () => {
    forgetAiKey();
    settings = loadAiSettings();
    keyEl.value = '';
    statusEl.textContent = 'Key removed from this browser.';
    syncFineprint();
    refresh();
  });
}

function updateProviderCopy(provider) {
  const config = PROVIDERS[provider] ?? PROVIDERS.gemini;
  consoleEl.href = config.console;
  consoleEl.textContent = `${config.consoleLabel} ↗`;
  keyEl.placeholder = config.placeholder;
  noteEl.textContent = `Saved in this browser only, and sent straight to ${config.label} — never to Light Blend or any other server. Anyone using this browser profile can read it, so use a key you can revoke.`;
}

function setSettingsOpen(open) {
  settingsEl.hidden = !open;
  settingsToggle.setAttribute('aria-expanded', String(open));
  if (!open) return;
  providerEl.value = settings.provider;
  keyEl.value = settings.key;
  modelEl.value = settings.model;
  statusEl.textContent = '';
  updateProviderCopy(settings.provider);
  providerEl.focus();
}

function syncFineprint() {
  if (settings.key) {
    const label = PROVIDERS[settings.provider].label;
    fineprintEl.textContent = `Using your own ${label} key, saved in this browser and sent only to ${label}.`;
    settingsToggle.classList.add('is-set');
    inputEl.placeholder = 'Make an apple, or ask how…';
  } else {
    fineprintEl.textContent =
      'Built-in guide: answers come from this page. Add your own key in Key settings to build objects from a sentence.';
    settingsToggle.classList.remove('is-set');
    inputEl.placeholder = 'Ask how to do something…';
  }
}

/* --- conversation --------------------------------------------------------- */

function refresh() {
  if (!root) return;
  const ctx = readContext();
  if (contextEl) contextEl.textContent = describeContext(ctx);

  syncFineprint();

  const questions = settings.key
    ? BUILD_PROMPTS.map((item) => ({ id: `prompt:${item.prompt}`, label: item.label, prompt: item.prompt }))
    : quickQuestions(ctx);
  const signature = `${settings.key ? 'ai' : 'faq'}|${questions.map((item) => item.id).join('|')}`;
  if (signature === lastQuick || !quickEl) return;

  lastQuick = signature;
  quickEl.replaceChildren(
    ...questions.map((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'assistant__chip';
      if (item.prompt) button.dataset.prompt = item.prompt;
      else button.dataset.quick = item.id;
      button.textContent = item.label;
      return button;
    })
  );
}

async function ask(text) {
  const value = String(text ?? '').trim();
  if (!value || busy) return;

  setSettingsOpen(false);
  pushUser(value);
  if (inputEl) inputEl.value = '';

  if (!settings.key) {
    const reply = answerQuestion(value, readContext());
    pushBot(reply);
    if (reply.id === 'faq' || BUILD_REQUEST.test(value)) pushKeyNudge();
    refresh();
    return;
  }

  const provider = PROVIDERS[settings.provider];
  setBusy(true);
  const pending = pushPending(`Thinking with ${provider.label}…`);

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 75000);

  try {
    const raw = await requestPlan({
      provider: settings.provider,
      key: settings.key,
      model: settings.model,
      system: SYSTEM_PROMPT,
      user: `SCENE\n${JSON.stringify(sceneSummary())}\n\nREQUEST\n${value}`,
      signal: controller.signal,
    });

    const result = validateReply(parseReply(raw));

    if (!result.ok) {
      pushError(
        'The AI sent commands I could not safely run, so nothing was changed.',
        result.errors.slice(0, 4).join(' ')
      );
      pushFaq();
      return;
    }

    presentPlan(result.plan);
  } catch (error) {
    const friendly =
      error instanceof AiError || error instanceof PlanError
        ? error.message
        : 'Something went wrong while talking to the provider. The scene is unchanged.';
    pushError(friendly, error instanceof PlanError ? 'The plan was not applied.' : '');
    if (error?.code === 'key' || error?.code === 'model') setSettingsOpen(true);
    pushFaq();
  } finally {
    window.clearTimeout(timer);
    pending.remove();
    setBusy(false);
    refresh();
  }
}

function setBusy(on) {
  busy = on;
  if (sendEl) sendEl.disabled = on;
  logEl?.setAttribute('aria-busy', String(on));
}

function askTopic(id, label) {
  if (label) pushUser(label);
  pushBot(answerTopic(id, readContext()));
  refresh();
}

function presentPlan(plan) {
  if (plan.highlight) highlightTool(plan.highlight);

  const bubble = document.createElement('div');
  bubble.className = 'assistant__msg assistant__msg--bot';

  if (plan.say) bubble.appendChild(textOf(plan.say));
  if (plan.answer) bubble.appendChild(textOf(plan.answer));

  if (plan.highlight) {
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'assistant__show';
    again.dataset.highlight = plan.highlight;
    again.textContent = 'Show me again';
    bubble.appendChild(again);
  }

  if (plan.commands.length) {
    bubble.appendChild(planCard(plan));
  } else if (!plan.say && !plan.answer) {
    bubble.appendChild(textOf('I could not turn that into a scene. Try naming the object and its parts.'));
  }

  append(bubble);
}

function planCard(plan) {
  const card = document.createElement('div');
  card.className = 'plan';

  const head = document.createElement('p');
  head.className = 'plan__head';
  head.textContent = `Ready to apply · ${plan.commands.length} step${plan.commands.length === 1 ? '' : 's'}`;

  const list = document.createElement('ol');
  list.className = 'plan__list';
  describePlan(plan).forEach((line) => {
    const item = document.createElement('li');
    item.textContent = line;
    list.appendChild(item);
  });

  const actions = document.createElement('div');
  actions.className = 'plan__actions';

  const apply = document.createElement('button');
  apply.type = 'button';
  apply.className = 'btn btn--sm btn--accent';
  apply.textContent = 'Apply';

  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'btn btn--sm btn--quiet';
  cancel.textContent = 'Cancel';

  const note = document.createElement('p');
  note.className = 'plan__note';
  note.textContent = 'Applying runs every step as one undo step. If a step fails, nothing is applied.';

  let settled = false;

  const finish = (text, tone = 'ok') => {
    const done = document.createElement('p');
    done.className = tone === 'error' ? 'plan__done plan__done--error' : 'plan__done';
    done.textContent = text;
    actions.replaceChildren(done);
    card.classList.add(tone === 'error' ? 'is-failed' : 'is-done');
    apply.disabled = true;
    cancel.disabled = true;
    note.hidden = true;
    settled = true;
  };

  apply.addEventListener('click', () => {
    if (settled) return;

    let result;
    try {
      result = applyPlan(plan);
    } catch (error) {
      const message =
        error instanceof PlanApplyError
          ? error.message
          : 'The plan stopped part-way. The scene was put back, so nothing was applied.';
      toast('Nothing was applied. The scene was put back.', { tone: 'error' });
      finish(message, 'error');
      refresh();
      return;
    }

    const parts = [];
    if (result.created) parts.push(`${result.created} object${result.created === 1 ? '' : 's'} added`);
    if (result.grouped) parts.push(`${result.grouped} group${result.grouped === 1 ? '' : 's'} made`);
    if (result.keyed) parts.push('animation added');
    toast(`${parts.join(', ') || 'Scene updated'}. Ctrl+Z undoes it.`);
    finish('Applied. Ctrl+Z undoes the whole step.');
    refresh();
  });

  cancel.addEventListener('click', () => {
    if (settled) return;
    finish('Cancelled. The scene is unchanged.');
  });

  actions.append(apply, cancel);
  card.append(head, list, actions, note);
  return card;
}

/* --- messages ------------------------------------------------------------- */

function pushUser(text) {
  const bubble = document.createElement('div');
  bubble.className = 'assistant__msg assistant__msg--user';
  bubble.appendChild(textOf(text));
  append(bubble);
}

function pushBot(reply, { followUps = true } = {}) {
  const bubble = document.createElement('div');
  bubble.className = 'assistant__msg assistant__msg--bot';
  bubble.appendChild(textOf(reply.text));

  if (reply.highlight) {
    const show = document.createElement('button');
    show.type = 'button';
    show.className = 'assistant__show';
    show.dataset.show = reply.id;
    show.textContent = reply.open ? 'Open and show me' : 'Show me';
    bubble.appendChild(show);
  }

  const chips = [...(followUps ? (reply.followUps ?? []) : []), ...(reply.related ?? [])];
  if (chips.length) {
    const row = document.createElement('div');
    row.className = 'assistant__chips';
    chips.slice(0, 4).forEach((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'assistant__chip';
      button.dataset.follow = item.id;
      button.textContent = item.label;
      row.appendChild(button);
    });
    bubble.appendChild(row);
  }

  append(bubble);
}

function pushPending(label) {
  const bubble = document.createElement('div');
  bubble.className = 'assistant__msg assistant__msg--bot';
  const body = textOf(label);
  body.classList.add('assistant__text--pending');
  bubble.appendChild(body);
  append(bubble);
  return bubble;
}

function pushError(message, detail) {
  const bubble = document.createElement('div');
  bubble.className = 'assistant__msg assistant__msg--bot';
  const body = textOf(message);
  body.classList.add('assistant__text--error');
  bubble.appendChild(body);
  if (detail) {
    const extra = document.createElement('p');
    extra.className = 'assistant__error-detail';
    extra.textContent = detail;
    bubble.appendChild(extra);
  }
  append(bubble);
}

function pushKeyNudge() {
  const bubble = document.createElement('div');
  bubble.className = 'assistant__msg assistant__msg--bot';
  bubble.appendChild(
    textOf(
      'Add your own API key and I can also build: describe an object or scene, I show the plan, and you press Apply. The key stays in this browser and goes only to the provider you choose.'
    )
  );

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'assistant__show';
  button.dataset.openKey = 'true';
  button.textContent = 'Add a key';
  bubble.appendChild(button);

  append(bubble);
}

function pushFaq() {
  const bubble = document.createElement('div');
  bubble.className = 'assistant__msg assistant__msg--bot';
  bubble.appendChild(textOf('The built-in guide still works while that is sorted out:'));

  const row = document.createElement('div');
  row.className = 'assistant__chips';
  quickQuestions(readContext()).forEach((item) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'assistant__chip';
    button.dataset.quick = item.id;
    button.textContent = item.label;
    row.appendChild(button);
  });
  bubble.appendChild(row);

  append(bubble);
}

function textOf(text) {
  const body = document.createElement('p');
  body.className = 'assistant__text';
  body.textContent = text;
  return body;
}

function append(node) {
  if (!logEl) return;
  logEl.appendChild(node);
  logEl.scrollTop = logEl.scrollHeight;
}

/* --- pointing at a control ------------------------------------------------ */

const OPEN_SLICE = {
  colour: () => toggleLook(true),
  lighting: () => toggleLight(true),
  modifiers: () => toggleMods(true),
  library: () => toggleLibrary(true),
};

function highlightTool(key) {
  const target = UI_TARGETS[key];
  if (!target) return;

  if (key === 'settings') setSettingsOpen(true);
  else OPEN_SLICE[key]?.();

  // Show it now for controls that are already on screen, then again after a
  // frame so a slice that just opened has laid itself out.
  flashSpotlight(target, 7000);
  requestAnimationFrame(() => flashSpotlight(target, 7000));
  toast(`Look for the lime outline around ${target.label}.`);
}

function showTopic(id) {
  const reply = answerTopic(id, readContext());

  if (reply.open === 'look') toggleLook(true);
  else if (reply.open === 'light') toggleLight(true);
  else if (reply.open === 'mods') toggleMods(true);

  if (!reply.highlight) {
    toast('Nothing to point at for that one — the panel explains it.');
    return;
  }

  flashSpotlight(reply.highlight, 7000);
  requestAnimationFrame(() => flashSpotlight(reply.highlight, 7000));
  toast(`Look for the lime outline around ${reply.highlight.label}.`);
}
