/**
 * Direct browser calls to the three providers the user can bring a key for.
 *
 * No SDK, no proxy, no server of ours. The key goes into the request the page
 * makes to the provider itself and is never sent anywhere else.
 */

export const PROVIDERS = {
  gemini: {
    label: 'Gemini',
    model: 'gemini-2.5-flash',
    placeholder: 'AIza…',
    console: 'https://aistudio.google.com/app/apikey',
    consoleLabel: 'Get a Gemini key',
  },
  claude: {
    label: 'Claude',
    model: 'claude-sonnet-4-5',
    placeholder: 'sk-ant-…',
    console: 'https://console.anthropic.com/settings/keys',
    consoleLabel: 'Get a Claude key',
  },
  openai: {
    label: 'OpenAI',
    model: 'gpt-4o-mini',
    placeholder: 'sk-…',
    console: 'https://platform.openai.com/api-keys',
    consoleLabel: 'Get an OpenAI key',
  },
};

export const PROVIDER_ORDER = ['gemini', 'claude', 'openai'];

export class AiError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AiError';
    this.code = code;
  }
}

function shortDetail(text, limit = 180) {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim();
  return value.length > limit ? `${value.slice(0, limit - 1)}…` : value;
}

function httpError(status, data, config, model) {
  const detail = shortDetail(data?.error?.message ?? data?.message ?? '');
  // A rejected-key message often repeats the key itself (masked); keep it out
  // of the conversation. Details for other statuses are useful.
  const suffix = detail && status !== 401 && status !== 403 ? ` ${config.label} said: “${detail}”` : '';

  if (status === 401 || status === 403) {
    return new AiError(
      'key',
      `${config.label} refused that key. Copy it again from the key page (${config.console.replace('https://', '')}) and save it.${suffix}`
    );
  }
  if (status === 404) {
    return new AiError(
      'model',
      `The model “${model}” is not available to this key. Open Key settings and try another model name.${suffix}`
    );
  }
  if (status === 429) {
    return new AiError(
      'quota',
      `The key works, but ${config.label} is rate-limiting it or the free quota is used up. Wait a moment, then try again.${suffix}`
    );
  }
  if (status === 400) {
    return new AiError(
      'request',
      `${config.label} did not accept the request. Check the key and model in Key settings.${suffix}`
    );
  }
  if (status >= 500) {
    return new AiError(
      'server',
      `${config.label} had a server problem. Try again in a moment.${suffix}`
    );
  }
  return new AiError('http', `${config.label} returned an error (${status}).${suffix}`);
}

function textFromOpenAi(data) {
  const choice = data?.choices?.[0];
  if (choice?.finish_reason === 'length') {
    throw new AiError('truncated', 'The answer was cut off before it finished. Ask for a smaller scene.');
  }
  return choice?.message?.content ?? '';
}

function textFromClaude(data) {
  if (data?.stop_reason === 'max_tokens') {
    throw new AiError('truncated', 'The answer was cut off before it finished. Ask for a smaller scene.');
  }
  return (data?.content ?? [])
    .filter((block) => block?.type === 'text')
    .map((block) => block.text)
    .join('');
}

function textFromGemini(data) {
  const candidate = data?.candidates?.[0];
  if (candidate?.finishReason === 'MAX_TOKENS') {
    throw new AiError('truncated', 'The answer was cut off before it finished. Ask for a smaller scene.');
  }
  if (candidate?.finishReason === 'SAFETY') {
    throw new AiError('refused', 'Gemini declined that request. Try wording it differently.');
  }
  return (candidate?.content?.parts ?? []).map((part) => part?.text ?? '').join('');
}

/**
 * Ask one provider for a plan and hand back the raw text. Everything about
 * the shape of the answer is the caller's business.
 */
export async function requestPlan({ provider, key, model, system, user, signal }) {
  const config = PROVIDERS[provider];
  if (!config) throw new AiError('provider', 'Choose a provider in Key settings first.');

  const apiKey = String(key ?? '').trim();
  if (!apiKey) throw new AiError('key', 'Add your own API key in Key settings first.');

  const chosen = String(model ?? '').trim() || config.model;
  let url;
  let body;
  const headers = { 'content-type': 'application/json' };

  if (provider === 'gemini') {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(chosen)}:generateContent`;
    headers['x-goog-api-key'] = apiKey;
    body = {
      system_instruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { temperature: 0.35, responseMimeType: 'application/json' },
    };
  } else if (provider === 'claude') {
    url = 'https://api.anthropic.com/v1/messages';
    headers['x-api-key'] = apiKey;
    headers['anthropic-version'] = '2023-06-01';
    // The Claude API only allows browser requests that opt in explicitly.
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
    body = { model: chosen, max_tokens: 3000, temperature: 0.35, system, messages: [{ role: 'user', content: user }] };
  } else {
    url = 'https://api.openai.com/v1/chat/completions';
    headers.authorization = `Bearer ${apiKey}`;
    body = {
      model: chosen,
      temperature: 0.35,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    };
  }

  let response;
  try {
    response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal });
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new AiError('timeout', `${config.label} took too long to answer. Try again, or ask for a smaller build.`);
    }
    throw new AiError(
      'network',
      `The request to ${config.label} never went through. Check your internet connection and the key in Key settings — a key the provider rejects can also end this way.`
    );
  }

  const raw = await response.text();
  let data = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }

  if (!response.ok) throw httpError(response.status, data, config, chosen);

  const text =
    provider === 'gemini'
      ? textFromGemini(data)
      : provider === 'claude'
        ? textFromClaude(data)
        : textFromOpenAi(data);

  if (!String(text).trim()) {
    throw new AiError('empty', `${config.label} answered with nothing usable. Try asking again.`);
  }
  return text;
}
