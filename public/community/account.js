import { initTheme } from '../components/theme.js';
import { toast } from '../components/toast.js';
import { loadCommunityConfig, isCommunityConfigured } from './config.js';
import { getSupabaseClient } from './supabase.js';
import {
  cleanEmail,
  defaultUsername,
  friendlyAccountError,
  friendlyAuthError,
  initialsFor,
  readAuthLink,
  validEmail,
  validateAvatarFile,
  validateUsername,
} from './validation.js';

initTheme();

const $ = (id) => document.getElementById(id);

const els = {
  loading: $('account-loading'),
  config: $('config-warning'),
  configDetail: $('config-detail'),
  auth: $('auth-screen'),
  tabs: $('auth-tabs'),
  tabSignin: $('tab-signin'),
  tabSignup: $('tab-signup'),
  authMessage: $('auth-message'),
  googleRow: $('auth-google'),
  google: $('google-button'),
  panels: {
    signin: $('panel-signin'),
    signup: $('panel-signup'),
    forgot: $('panel-forgot'),
    reset: $('panel-reset'),
  },
  signinForm: $('signin-form'),
  signinEmail: $('signin-email'),
  signinPassword: $('signin-password'),
  resend: $('resend-confirmation'),
  signupForm: $('signup-form'),
  signupEmail: $('signup-email'),
  signupPassword: $('signup-password'),
  signupConfirm: $('signup-confirm'),
  forgotForm: $('forgot-form'),
  forgotEmail: $('forgot-email'),
  resetForm: $('reset-form'),
  resetPassword: $('reset-password'),
  resetConfirm: $('reset-confirm'),
  profile: $('profile-screen'),
  profileName: $('profile-username-display'),
  profileEmail: $('profile-email'),
  accountEmail: $('account-email'),
  profileMember: $('profile-member'),
  avatarImg: $('profile-avatar-img'),
  avatarFallback: $('profile-avatar-fallback'),
  profileMessage: $('profile-message'),
  profileForm: $('profile-form'),
  username: $('profile-username'),
  bio: $('profile-bio'),
  bioCount: $('bio-count'),
  profileSave: $('profile-save'),
  avatarButton: $('avatar-button'),
  avatarInput: $('avatar-input'),
  avatarText: $('avatar-text'),
  logout: $('logout-button'),
  projectsList: $('projects-list'),
  projectsEmpty: $('projects-empty'),
  projectsCount: $('projects-count'),
  projectsMessage: $('projects-message'),
  deleteOpen: $('delete-open'),
  deleteDialog: $('delete-dialog'),
  deleteConfirm: $('delete-confirm'),
  deleteCancel: $('delete-cancel'),
  deleteButton: $('delete-account'),
  deleteMessage: $('delete-message'),
};

let supabase = null;
let session = null;
let user = null;
let profile = null;
let activeUserId = null;
let entering = false;

const initialLink = readAuthLink(window.location.search, window.location.hash);
let recoveryIntent = initialLink.recovery;

// A used or expired email link comes back as an error instead of a session.
const linkProblem = !initialLink.error
  ? ''
  : initialLink.errorCode === 'otp_expired' ||
      /expired/i.test(initialLink.errorDescription)
    ? 'That link is invalid or has expired. Request a new confirmation link or a password reset below.'
    : 'That sign-in did not finish. Try again from this page.';

/* -------------------------------------------------------------------------
   Small helpers
   ---------------------------------------------------------------------- */

function accountUrl(search = '') {
  return new URL(`account.html${search}`, window.location.href).href;
}

function stripAccountQuery() {
  const url = new URL(window.location.href);
  url.search = '';
  window.history.replaceState({}, '', `${url.pathname}${url.hash}`);
}

const AUTH_HASH = /(?:^|[#&])(access_token|refresh_token|error|error_code)=/;

/**
 * Email links carry their session in the address bar. Take the tokens back out
 * once the client has read them: otherwise they sit in the history and on
 * screen after the page has already used them.
 */
function clearAuthHash() {
  if (!AUTH_HASH.test(window.location.hash)) return;
  const url = new URL(window.location.href);
  url.hash = '';
  window.history.replaceState({}, '', `${url.pathname}${url.search}`);
}

function setMessage(element, text, tone = 'error') {
  if (!element) return;
  element.textContent = text;
  element.hidden = !text;
  element.classList.toggle('form-message--error', Boolean(text) && tone === 'error');
  element.classList.toggle('form-message--ok', Boolean(text) && tone === 'ok');
}

function clearMessage(element) {
  setMessage(element, '');
}

function setBusy(button, busy) {
  if (!button) return;
  button.disabled = busy;
  button.setAttribute('aria-busy', String(busy));
}

function clearSecrets() {
  for (const input of [
    els.signinPassword,
    els.signupPassword,
    els.signupConfirm,
    els.resetPassword,
    els.resetConfirm,
  ]) {
    if (input) input.value = '';
  }
}

function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function setAvatar(url, name, email) {
  const fallback = initialsFor(name, email);
  els.avatarFallback.textContent = fallback;
  if (url) {
    els.avatarImg.src = url;
    els.avatarImg.alt = `${name || 'Your'} avatar`;
    els.avatarImg.hidden = false;
    els.avatarFallback.hidden = true;
    els.avatarImg.onerror = () => {
      els.avatarImg.hidden = true;
      els.avatarFallback.hidden = false;
    };
  } else {
    els.avatarImg.hidden = true;
    els.avatarImg.removeAttribute('src');
    els.avatarFallback.hidden = false;
  }
}

function avatarPath(url) {
  if (!url) return null;
  const marker = '/storage/v1/object/public/avatars/';
  const at = url.indexOf(marker);
  if (at === -1) return null;
  try {
    return decodeURIComponent(url.slice(at + marker.length).split('?')[0]);
  } catch {
    return null;
  }
}

async function removeAvatar(url) {
  const path = avatarPath(url);
  if (!path || !supabase) return;
  try {
    await supabase.storage.from('avatars').remove([path]);
  } catch {
    // The account is still worth saving/deleting if old storage cleanup fails.
  }
}

/* -------------------------------------------------------------------------
   Page states
   ---------------------------------------------------------------------- */

function showLoading() {
  els.loading.hidden = false;
  els.config.hidden = true;
  els.auth.hidden = true;
  els.profile.hidden = true;
}

function hideLoading() {
  els.loading.hidden = true;
}

function showConfig(detail = '') {
  hideLoading();
  els.auth.hidden = true;
  els.profile.hidden = true;
  els.config.hidden = false;
  if (detail) {
    els.configDetail.textContent = detail;
    els.configDetail.hidden = false;
  }
  document.title = 'Account setup — Light Blend';
}

function showAuth(mode = 'signin') {
  hideLoading();
  els.config.hidden = true;
  els.profile.hidden = true;
  els.auth.hidden = false;
  setAuthMode(mode);
}

function showProfile() {
  hideLoading();
  els.config.hidden = true;
  els.auth.hidden = true;
  els.profile.hidden = false;
  document.title = 'Your profile — Light Blend';
}

function setAuthMode(mode, focus = false) {
  const known = Object.hasOwn(els.panels, mode) ? mode : 'signin';
  if (known !== 'reset') recoveryIntent = false;
  for (const [name, panel] of Object.entries(els.panels)) {
    panel.hidden = name !== known;
  }

  const simple = known === 'signin' || known === 'signup';
  els.tabs.hidden = !simple;
  els.googleRow.hidden = !simple;
  els.tabSignin.setAttribute('aria-selected', String(known === 'signin'));
  els.tabSignup.setAttribute('aria-selected', String(known === 'signup'));
  els.tabSignin.tabIndex = known === 'signin' ? 0 : -1;
  els.tabSignup.tabIndex = known === 'signup' ? 0 : -1;
  clearMessage(els.authMessage);

  if (known === 'reset') {
    const usable = Boolean(session?.user);
    els.resetPassword.disabled = !usable;
    els.resetConfirm.disabled = !usable;
    els.resetForm.querySelector('button[type="submit"]').disabled = !usable;
  }

  if (known === 'signin') document.title = 'Sign in — Light Blend';
  if (known === 'signup') document.title = 'Create an account — Light Blend';
  if (known === 'forgot') document.title = 'Reset your password — Light Blend';
  if (known === 'reset') document.title = 'Choose a new password — Light Blend';

  if (focus) {
    const input = els.panels[known]?.querySelector('input:not([type="hidden"])');
    input?.focus({ preventScroll: true });
  }
}

function showResetForm({ expired = false } = {}) {
  els.config.hidden = true;
  els.profile.hidden = true;
  els.auth.hidden = false;
  hideLoading();
  setAuthMode('reset');
  if (expired || !session?.user) {
    setMessage(
      els.authMessage,
      'This reset link is invalid or has expired. Request a new one from the sign-in form.',
      'error'
    );
    document.title = 'Reset link expired — Light Blend';
  }
}

/* -------------------------------------------------------------------------
   Profile and projects
   ---------------------------------------------------------------------- */

function paintShell() {
  els.profileEmail.textContent = user?.email || '';
  els.accountEmail.textContent = user?.email || '';
  els.profileMember.textContent = user?.created_at ? `Joined ${formatDate(user.created_at)}` : '';
  els.profileName.textContent = profile?.username ? `@${profile.username}` : 'Your profile';
  setAvatar(profile?.avatar_url, profile?.username || '', user?.email || '');
}

function setProfileControls(enabled) {
  for (const control of els.profileForm.querySelectorAll('input, textarea, button')) {
    control.disabled = !enabled;
  }
  els.avatarInput.disabled = !enabled;
  els.avatarButton.disabled = !enabled;
}

function paintProfile() {
  paintShell();
  els.username.value = profile?.username || '';
  els.bio.value = profile?.bio || '';
  els.bioCount.textContent = String(els.bio.value.length);
  setProfileControls(Boolean(profile));
  clearMessage(els.profileMessage);
}

async function loadProfile() {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, avatar_url, bio, created_at')
    .eq('id', user.id)
    .maybeSingle();

  if (error) throw error;

  if (data) {
    profile = data;
    return;
  }

  // The signup trigger normally creates this row. If an older account missed
  // it, make one now with the same shape the trigger would have produced.
  const username = defaultUsername(user);
  const inserted = await supabase
    .from('profiles')
    .insert({ id: user.id, username })
    .select('id, username, avatar_url, bio, created_at')
    .single();

  if (inserted.error) throw inserted.error;
  profile = inserted.data;
}

function renderProjects(projects) {
  els.projectsList.replaceChildren();
  els.projectsEmpty.hidden = projects.length > 0;
  els.projectsCount.textContent =
    projects.length === 1 ? '1 saved project' : `${projects.length} saved projects`;
  clearMessage(els.projectsMessage);

  if (!projects.length) return;

  const fragment = document.createDocumentFragment();
  for (const project of projects) {
    const row = document.createElement('article');
    row.className = 'project-row';

    let thumb;
    if (project.thumbnail_url) {
      thumb = document.createElement('img');
      thumb.className = 'project-row__thumb';
      thumb.src = project.thumbnail_url;
      thumb.alt = '';
      thumb.loading = 'lazy';
    } else {
      thumb = document.createElement('div');
      thumb.className = 'project-row__thumb project-row__thumb--empty';
      thumb.textContent = '3D';
      thumb.setAttribute('aria-hidden', 'true');
    }

    const body = document.createElement('div');
    body.className = 'project-row__body';
    const title = document.createElement('h3');
    title.className = 'project-row__title';
    title.textContent = project.title || 'Untitled scene';
    const meta = document.createElement('p');
    meta.className = 'project-row__meta';
    meta.textContent = project.updated_at ? `Updated ${formatDate(project.updated_at)}` : '';
    body.append(title, meta);

    const status = document.createElement('span');
    status.className = `status ${project.is_published ? 'status--public' : 'status--private'}`;
    status.textContent = project.is_published ? 'Published' : 'Private';

    row.append(thumb, body, status);
    fragment.append(row);
  }
  els.projectsList.append(fragment);
}

function renderProjectsError(message) {
  els.projectsList.replaceChildren();
  els.projectsEmpty.hidden = true;
  els.projectsCount.textContent = 'My projects';
  setMessage(els.projectsMessage, message, 'error');
}

async function loadProjects() {
  const { data, error } = await supabase
    .from('projects')
    .select('id, title, is_published, updated_at, thumbnail_url')
    .eq('owner_id', user.id)
    .order('updated_at', { ascending: false })
    .limit(50);

  if (error) {
    renderProjectsError(friendlyAccountError(error));
    return;
  }
  renderProjects(data ?? []);
}

async function enterAccount(nextSession, { force = false } = {}) {
  if (!nextSession?.user || entering) return;
  const nextUser = nextSession.user;
  if (!force && activeUserId === nextUser.id && profile) return;

  entering = true;
  clearSecrets();
  const expectedId = nextUser.id;
  session = nextSession;
  user = nextUser;
  activeUserId = expectedId;
  profile = null;

  paintShell();
  showProfile();
  setProfileControls(false);
  clearMessage(els.profileMessage);
  clearMessage(els.projectsMessage);

  try {
    await loadProfile();
    if (activeUserId !== expectedId) {
      entering = false;
      return;
    }
    paintProfile();
  } catch (error) {
    if (activeUserId !== expectedId) {
      entering = false;
      return;
    }
    setMessage(els.profileMessage, friendlyAccountError(error), 'error');
    setProfileControls(false);
  }

  paintShell();
  await loadProjects();
  if (activeUserId !== expectedId) {
    entering = false;
    return;
  }
  entering = false;
}

/* -------------------------------------------------------------------------
   Auth actions
   ---------------------------------------------------------------------- */

async function signIn(event) {
  event.preventDefault();
  const email = cleanEmail(els.signinEmail.value);
  const password = els.signinPassword.value;

  if (!validEmail(email)) {
    setMessage(els.authMessage, 'Enter a valid email address.', 'error');
    els.signinEmail.focus();
    return;
  }
  if (!password) {
    setMessage(els.authMessage, 'Enter your password.', 'error');
    els.signinPassword.focus();
    return;
  }

  const button = els.signinForm.querySelector('button[type="submit"]');
  setBusy(button, true);
  clearMessage(els.authMessage);

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  setBusy(button, false);

  if (error) {
    setMessage(els.authMessage, friendlyAuthError(error), 'error');
    return;
  }
  if (data.session) {
    session = data.session;
    await enterAccount(data.session, { force: true });
  }
}

async function signUp(event) {
  event.preventDefault();
  const email = cleanEmail(els.signupEmail.value);
  const password = els.signupPassword.value;
  const confirm = els.signupConfirm.value;

  if (!validEmail(email)) {
    setMessage(els.authMessage, 'Enter a valid email address.', 'error');
    els.signupEmail.focus();
    return;
  }
  if (password.length < 8) {
    setMessage(els.authMessage, 'Use at least 8 characters for your password.', 'error');
    els.signupPassword.focus();
    return;
  }
  if (password !== confirm) {
    setMessage(els.authMessage, 'Those passwords do not match.', 'error');
    els.signupConfirm.focus();
    return;
  }

  const button = els.signupForm.querySelector('button[type="submit"]');
  setBusy(button, true);
  clearMessage(els.authMessage);

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: accountUrl() },
  });
  setBusy(button, false);

  if (error) {
    setMessage(els.authMessage, friendlyAuthError(error), 'error');
    return;
  }

  if (data.session) {
    session = data.session;
    await enterAccount(data.session, { force: true });
    return;
  }

  setMessage(
    els.authMessage,
    `Check your inbox at ${email}. Open the confirmation link on any device to finish signing in.`,
    'ok'
  );
}

async function resendConfirmation() {
  const email = cleanEmail(els.signinEmail.value);
  if (!validEmail(email)) {
    setMessage(els.authMessage, 'Type your email above, then send a new confirmation link.', 'error');
    els.signinEmail.focus();
    return;
  }

  setBusy(els.resend, true);
  clearMessage(els.authMessage);

  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: accountUrl() },
  });
  setBusy(els.resend, false);

  if (error) {
    setMessage(els.authMessage, friendlyAuthError(error), 'error');
    return;
  }

  // Auth answers 200 whether or not that address still needs confirming, so
  // the note below never reveals which addresses have accounts.
  setMessage(
    els.authMessage,
    `If ${email} still needs confirming, a new link is on its way. Open it on any device.`,
    'ok'
  );
}

async function continueWithGoogle() {
  if (!supabase) return;
  setBusy(els.google, true);
  clearMessage(els.authMessage);

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: accountUrl(),
      queryParams: { prompt: 'select_account' },
    },
  });

  if (error) {
    setBusy(els.google, false);
    setMessage(els.authMessage, friendlyAuthError(error), 'error');
  }
  // On success the browser leaves for Google; nothing else to do here.
}

async function sendReset(event) {
  event.preventDefault();
  const email = cleanEmail(els.forgotEmail.value);
  if (!validEmail(email)) {
    setMessage(els.authMessage, 'Enter a valid email address.', 'error');
    els.forgotEmail.focus();
    return;
  }

  const button = els.forgotForm.querySelector('button[type="submit"]');
  setBusy(button, true);
  clearMessage(els.authMessage);

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: accountUrl(),
  });
  setBusy(button, false);

  if (error && (error.status === 429 || error.code === 'over_email_send_rate_limit')) {
    setMessage(els.authMessage, friendlyAuthError(error), 'error');
    return;
  }

  // The same answer whether or not that address has an account.
  setMessage(
    els.authMessage,
    `If ${email} has an account, a reset link is on its way. Open it on this device.`,
    'ok'
  );
}

async function savePassword(event) {
  event.preventDefault();
  if (!session?.user) {
    showResetForm({ expired: true });
    return;
  }

  const password = els.resetPassword.value;
  const confirm = els.resetConfirm.value;
  if (password.length < 8) {
    setMessage(els.authMessage, 'Use at least 8 characters for your password.', 'error');
    els.resetPassword.focus();
    return;
  }
  if (password !== confirm) {
    setMessage(els.authMessage, 'Those passwords do not match.', 'error');
    els.resetConfirm.focus();
    return;
  }

  const button = els.resetForm.querySelector('button[type="submit"]');
  setBusy(button, true);
  clearMessage(els.authMessage);

  const { error } = await supabase.auth.updateUser({ password });
  setBusy(button, false);

  if (error) {
    setMessage(els.authMessage, friendlyAuthError(error), 'error');
    return;
  }

  recoveryIntent = false;
  stripAccountQuery();
  toast('Password updated. You are signed in.');

  const { data } = await supabase.auth.getSession();
  if (data.session) {
    activeUserId = null;
    await enterAccount(data.session, { force: true });
  } else {
    showAuth('signin');
  }
}

/* -------------------------------------------------------------------------
   Profile actions
   ---------------------------------------------------------------------- */

async function saveProfile(event) {
  event.preventDefault();
  if (!profile) return;

  const username = els.username.value.trim();
  const bio = els.bio.value.trim();
  const problem = validateUsername(username);
  if (problem) {
    setMessage(els.profileMessage, problem, 'error');
    els.username.focus();
    return;
  }
  if (bio.length > 280) {
    setMessage(els.profileMessage, 'Keep your bio to 280 characters.', 'error');
    els.bio.focus();
    return;
  }

  setBusy(els.profileSave, true);
  clearMessage(els.profileMessage);

  const { data, error } = await supabase
    .from('profiles')
    .update({ username, bio })
    .eq('id', user.id)
    .select('id, username, avatar_url, bio, created_at')
    .single();

  setBusy(els.profileSave, false);

  if (error) {
    setMessage(els.profileMessage, friendlyAccountError(error), 'error');
    return;
  }

  profile = data;
  paintProfile();
  toast('Profile saved.');
}

async function uploadAvatar() {
  const file = els.avatarInput.files?.[0];
  els.avatarInput.value = '';
  if (!file || !profile || !user) return;

  const checked = validateAvatarFile(file);
  if (!checked.ok) {
    toast(checked.error, { tone: 'error' });
    return;
  }

  els.avatarInput.disabled = true;
  els.avatarButton.disabled = true;
  els.avatarText.textContent = 'Uploading…';
  clearMessage(els.profileMessage);

  const path = `${user.id}/avatar-${Date.now()}.${checked.ext}`;
  const upload = await supabase.storage.from('avatars').upload(path, file, {
    contentType: file.type,
    cacheControl: '3600',
    upsert: false,
  });

  if (upload.error) {
    els.avatarInput.disabled = false;
    els.avatarButton.disabled = false;
    els.avatarText.textContent = 'Change photo';
    toast(friendlyAccountError(upload.error), { tone: 'error' });
    return;
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from('avatars').getPublicUrl(path);

  const { data, error } = await supabase
    .from('profiles')
    .update({ avatar_url: publicUrl })
    .eq('id', user.id)
    .select('id, username, avatar_url, bio, created_at')
    .single();

  els.avatarInput.disabled = false;
  els.avatarButton.disabled = false;
  els.avatarText.textContent = 'Change photo';

  if (error) {
    await removeAvatar(publicUrl);
    toast(friendlyAccountError(error), { tone: 'error' });
    return;
  }

  const oldAvatar = profile.avatar_url;
  profile = data;
  paintShell();
  await removeAvatar(oldAvatar);
  toast('Avatar updated.');
}

async function logOut() {
  setBusy(els.logout, true);
  const { error } = await supabase.auth.signOut();
  setBusy(els.logout, false);
  if (error) {
    toast(friendlyAuthError(error), { tone: 'error' });
    return;
  }
  toast('Signed out.');
}

async function deleteAccount() {
  if (!els.deleteConfirm.checked || !user) return;

  setBusy(els.deleteButton, true);
  clearMessage(els.deleteMessage);

  if (profile?.avatar_url) await removeAvatar(profile.avatar_url);

  const { error } = await supabase.rpc('delete_my_account');

  if (error) {
    setBusy(els.deleteButton, false);
    setMessage(els.deleteMessage, friendlyAccountError(error), 'error');
    return;
  }

  els.deleteDialog.close();
  session = null;
  user = null;
  profile = null;
  activeUserId = null;
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // The account is already gone; a local sign-out failure must not hide that.
  }
  showAuth('signin');
  toast('Your account and cloud data were deleted.');
}

/* -------------------------------------------------------------------------
   Wiring
   ---------------------------------------------------------------------- */

function bindPage() {
  document.querySelectorAll('[data-auth-mode]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      const mode = button.dataset.authMode;
      if (mode === 'forgot') {
        els.forgotEmail.value = els.signinEmail.value || els.signupEmail.value || '';
      }
      setAuthMode(mode, true);
    });
  });

  els.tabSignin.addEventListener('click', () => setAuthMode('signin', true));
  els.tabSignup.addEventListener('click', () => setAuthMode('signup', true));
  els.tabs.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next = els.tabSignin.getAttribute('aria-selected') === 'true' ? 'signup' : 'signin';
    setAuthMode(next, true);
  });
  els.google.addEventListener('click', continueWithGoogle);

  els.signinForm.addEventListener('submit', signIn);
  els.resend.addEventListener('click', resendConfirmation);
  els.signupForm.addEventListener('submit', signUp);
  els.forgotForm.addEventListener('submit', sendReset);
  els.resetForm.addEventListener('submit', savePassword);
  els.profileForm.addEventListener('submit', saveProfile);

  els.bio.addEventListener('input', () => {
    els.bioCount.textContent = String(els.bio.value.length);
  });
  els.avatarButton.addEventListener('click', () => els.avatarInput.click());
  els.avatarInput.addEventListener('change', uploadAvatar);
  els.logout.addEventListener('click', logOut);

  els.deleteOpen.addEventListener('click', () => {
    els.deleteConfirm.checked = false;
    els.deleteButton.disabled = true;
    clearMessage(els.deleteMessage);
    els.deleteDialog.showModal();
  });
  els.deleteConfirm.addEventListener('change', () => {
    els.deleteButton.disabled = !els.deleteConfirm.checked;
  });
  els.deleteButton.addEventListener('click', deleteAccount);
  els.deleteCancel.addEventListener('click', () => els.deleteDialog.close());
  els.deleteDialog.addEventListener('close', () => {
    els.deleteConfirm.checked = false;
    els.deleteButton.disabled = true;
    setBusy(els.deleteButton, false);
    clearMessage(els.deleteMessage);
  });
}

function resetSessionState() {
  clearSecrets();
  session = null;
  user = null;
  profile = null;
  activeUserId = null;
  recoveryIntent = false;
}

async function onAuthEvent(event, nextSession) {
  if (nextSession?.user) clearAuthHash();

  if (event === 'SIGNED_OUT') {
    resetSessionState();
    showAuth('signin');
    return;
  }

  if (event === 'PASSWORD_RECOVERY') {
    recoveryIntent = true;
    if (nextSession?.user) {
      session = nextSession;
      user = nextSession.user;
      showResetForm();
    }
    return;
  }

  if (event === 'USER_UPDATED' && nextSession?.user) {
    session = nextSession;
    user = nextSession.user;
    if (profile) {
      try {
        await loadProfile();
        paintProfile();
      } catch (error) {
        setMessage(els.profileMessage, friendlyAccountError(error), 'error');
      }
    }
    return;
  }

  if (event === 'TOKEN_REFRESHED' && nextSession?.user) {
    session = nextSession;
    user = nextSession.user;
    return;
  }

  // A recovery link also signs the visitor in. Keep the reset form on screen
  // instead of dropping them on a profile they did not ask to see.
  if (
    nextSession?.user &&
    (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') &&
    !recoveryIntent
  ) {
    session = nextSession;
    await enterAccount(nextSession);
  }
}

async function init() {
  bindPage();
  showLoading();

  const config = await loadCommunityConfig();
  if (!isCommunityConfigured(config)) {
    showConfig();
    return;
  }

  try {
    supabase = await getSupabaseClient();
  } catch {
    showConfig('The account library could not load. Check your connection and reload the page.');
    return;
  }
  if (!supabase) {
    showConfig();
    return;
  }

  supabase.auth.onAuthStateChange((event, nextSession) => {
    // Supabase asks callbacks to stay quick. Defer work that queries tables.
    window.setTimeout(() => {
      void onAuthEvent(event, nextSession);
    }, 0);
  });

  const { data, error } = await supabase.auth.getSession();
  session = data?.session ?? null;
  clearAuthHash();

  // An expired or already-used link arrives as an error instead of a session.
  // Say so rather than looking silently signed out. Someone already signed in
  // on this browser keeps their profile and only gets the note.
  if (linkProblem) {
    clearSecrets();
    if (session?.user) {
      await enterAccount(session);
      toast(linkProblem, { tone: 'error' });
    } else {
      showAuth('signin');
      setMessage(els.authMessage, linkProblem, 'error');
    }
    return;
  }

  if (error) {
    showAuth('signin');
    setMessage(els.authMessage, friendlyAuthError(error), 'error');
    return;
  }

  if (recoveryIntent) {
    if (session?.user) {
      user = session.user;
      showResetForm();
    } else {
      showResetForm({ expired: true });
    }
    return;
  }

  if (session?.user) {
    await enterAccount(session);
    return;
  }

  showAuth('signin');
}

void init();
