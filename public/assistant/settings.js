/**
 * The user's own AI key, kept in this browser and nowhere else.
 *
 * localStorage is the only store: nothing here uploads, syncs or logs a key.
 * A failed write (private windows, storage blocked) is reported to the panel
 * instead of being swallowed.
 */
import { PROVIDERS } from './providers.js';

const PROVIDER_KEY = 'lb-ai-provider';
const API_KEY = 'lb-ai-key';
const modelKey = (provider) => `lb-ai-model-${provider}`;

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function read(store, name) {
  if (!store) return null;
  try {
    return store.getItem(name);
  } catch {
    return null;
  }
}

function write(store, name, value) {
  if (!store) return false;
  try {
    store.setItem(name, value);
    return true;
  } catch {
    return false;
  }
}

export function loadAiSettings() {
  const store = storage();
  const saved = read(store, PROVIDER_KEY);
  const provider = PROVIDERS[saved] ? saved : 'gemini';
  const key = read(store, API_KEY) ?? '';
  const model = read(store, modelKey(provider)) || PROVIDERS[provider].model;
  return { provider, key, model };
}

/** Save provider, key and model together. Refuses to store an empty key. */
export function saveAiSettings({ provider, key, model }) {
  const store = storage();
  if (!store) {
    return {
      ok: false,
      error: 'This browser blocked local storage, so the key cannot be saved. Private windows sometimes do this.',
    };
  }

  const chosen = PROVIDERS[provider] ? provider : 'gemini';
  const trimmedKey = String(key ?? '').trim();
  if (!trimmedKey) {
    return { ok: false, error: 'Paste a key first, or press Forget to remove the saved one.' };
  }

  const okProvider = write(store, PROVIDER_KEY, chosen);
  const okKey = write(store, API_KEY, trimmedKey);
  const okModel = write(store, modelKey(chosen), String(model ?? '').trim() || PROVIDERS[chosen].model);
  if (!okProvider || !okKey || !okModel) {
    return {
      ok: false,
      error: 'This browser would not save the key. Try a normal window rather than a private one.',
    };
  }

  return { ok: true, settings: loadAiSettings() };
}

/** Remove the key; the chosen provider and model stay as a convenience. */
export function forgetAiKey() {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(API_KEY);
  } catch {
    /* nothing stored, nothing to remove */
  }
}
