/**
 * Public runtime configuration.
 *
 * config.ps1 turns .env into config.json next to the pages. The page fetches
 * that file instead of baking keys into JavaScript, so the same source can run
 * locally and in the published site. Only the Supabase URL and public anon key
 * belong in it.
 */

let cached = null;

function cleanUrl(value) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    return url.href.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export async function loadCommunityConfig() {
  if (cached) return cached;

  let supabaseUrl = '';
  let supabaseAnonKey = '';

  try {
    const response = await fetch(new URL('../config.json', import.meta.url), {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (response.ok) {
      const data = await response.json();
      supabaseUrl = cleanUrl(data?.supabaseUrl);
      supabaseAnonKey =
        typeof data?.supabaseAnonKey === 'string' ? data.supabaseAnonKey.trim().slice(0, 4096) : '';
      if (supabaseAnonKey.length < 20) supabaseAnonKey = '';
    }
  } catch {
    // No config yet is a normal first-run state, not an error.
  }

  cached = { supabaseUrl, supabaseAnonKey };
  return cached;
}

export function isCommunityConfigured(config) {
  return Boolean(config?.supabaseUrl && config?.supabaseAnonKey);
}
