const USERNAME_RE = /^[A-Za-z0-9_]{3,24}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

const AVATAR_TYPES = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
]);

export function cleanEmail(value) {
  return String(value ?? '').trim().toLowerCase();
}

export function validEmail(value) {
  return EMAIL_RE.test(cleanEmail(value));
}

/** Returns an empty string when the username is valid. */
export function validateUsername(value) {
  const username = String(value ?? '').trim();
  if (!username) return 'Choose a username.';
  if (!USERNAME_RE.test(username)) {
    return 'Use 3–24 letters, numbers or underscores.';
  }
  return '';
}

export function defaultUsername(user) {
  // Profiles are public, so the generated starter name must not be derived
  // from the email address. The owner can change it on the profile page.
  const suffix = String(user?.id ?? '')
    .replace(/-/g, '')
    .slice(0, 6);
  return `maker_${suffix || 'creator'}`.slice(0, 24);
}

export function validateAvatarFile(file) {
  if (!file) return { ok: false, error: 'Choose an image first.' };
  const ext = AVATAR_TYPES.get(file.type);
  if (!ext) return { ok: false, error: 'Use a PNG, JPEG or WebP image.' };
  if (file.size === 0) return { ok: false, error: 'That image is empty.' };
  if (file.size > AVATAR_MAX_BYTES) {
    return { ok: false, error: 'That image is larger than 2 MB.' };
  }
  return { ok: true, ext };
}

/**
 * What an emailed sign-in link carried back: a confirmation, a recovery, or an
 * error. Supabase puts results in the hash for the implicit flow and in the
 * query for errors and older links, so both are read.
 */
export function readAuthLink(search = '', hash = '') {
  const query = new URLSearchParams(String(search).replace(/^\?/, ''));
  const fragment = new URLSearchParams(String(hash).replace(/^#/, ''));
  const pick = (name) => fragment.get(name) || query.get(name) || '';

  return {
    type: pick('type'),
    error: pick('error'),
    errorCode: pick('error_code'),
    errorDescription: pick('error_description'),
    recovery: query.has('recovery') || pick('type') === 'recovery',
    link: Boolean(pick('access_token') || pick('code') || pick('token_hash')),
  };
}

export function initialsFor(name, email = '') {
  const source = String(name || email.split('@')[0] || 'LB').trim();
  const words = source.split(/[\s_.-]+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

const messageOf = (error) => String(error?.message ?? '').toLowerCase();

export function friendlyAuthError(error) {
  const message = messageOf(error);
  const code = String(error?.code ?? '').toLowerCase();

  if (code === 'invalid_credentials' || message.includes('invalid login credentials')) {
    return 'That email and password do not match. Check them and try again.';
  }
  if (code === 'email_not_confirmed' || message.includes('email not confirmed')) {
    return 'Confirm your email first — the link is in your inbox.';
  }
  if (
    code === 'user_already_exists' ||
    code === 'email_exists' ||
    message.includes('already registered') ||
    message.includes('already exists')
  ) {
    return 'An account with that email already exists. Sign in instead.';
  }
  if (code === 'weak_password' || message.includes('password should be at least')) {
    return 'Use at least 8 characters for your password.';
  }
  if (
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    error?.status === 429 ||
    message.includes('rate limit')
  ) {
    return 'Too many attempts. Wait a minute, then try again.';
  }
  if (code === 'signup_disabled') {
    return 'New sign-ups are turned off right now.';
  }
  if (code === 'provider_disabled') {
    return 'That sign-in provider is not switched on yet.';
  }
  if (
    error?.name === 'AuthRetryableFetchError' ||
    message.includes('failed to fetch') ||
    message.includes('network')
  ) {
    return 'Could not reach the account server. Check your connection and try again.';
  }
  if (code === 'validation_failed' || message.includes('invalid email')) {
    return 'That email address does not look right.';
  }
  return 'Something went wrong. Please try again.';
}

export function friendlyAccountError(error) {
  const message = messageOf(error);
  const code = String(error?.code ?? '').toUpperCase();

  if (code === '23505' || message.includes('duplicate key')) {
    return 'That username is already taken. Try another one.';
  }
  if (code === '42501' || message.includes('row-level security')) {
    return 'You can only change your own account.';
  }
  if (
    code === 'PGRST202' ||
    (message.includes('function') &&
      (message.includes('not exist') || message.includes('could not find')))
  ) {
    return 'Account deletion is not set up yet. Run supabase/schema.sql.';
  }
  if (code === '42P01' || (message.includes('relation') && message.includes('does not exist'))) {
    return 'The account database is not set up yet. Run supabase/schema.sql.';
  }
  if (message.includes('payload') || message.includes('too large') || error?.statusCode === 413) {
    return 'That file is too large.';
  }
  if (error?.name === 'AuthRetryableFetchError' || message.includes('failed to fetch')) {
    return 'Could not reach the account server. Check your connection and try again.';
  }
  return 'That did not save. Please try again.';
}
