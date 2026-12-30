// The owner's console: its URLs and its calls to /api/superadmin. Nothing here is shared with the gym app.
//   /superadmin/login      sign in
//   /superadmin/home       dashboard: gyms and their students
//   /superadmin/gym?name=...   everything about one gym
//   /superadmin/register   register a new gym
//   /superadmin/forgot-password   asks for an email to send a reset link to
//   /superadmin/set-password?token=...   the link emailed to a new super admin (or after "forgot password"), to choose their password
// Matching ignores capital letters, so /Superadmin/Login and /superAdmin/login open the same page.

export const SUPER_ROOT = '/superadmin';
export const SUPER_PATHS = {
  login: `${SUPER_ROOT}/login`,
  home: `${SUPER_ROOT}/home`,
  gym: `${SUPER_ROOT}/gym`,
  register: `${SUPER_ROOT}/register`,
  setPassword: `${SUPER_ROOT}/set-password`,
  forgot: `${SUPER_ROOT}/forgot-password`,
};

const clean = (pathname) => String(pathname || '').toLowerCase().replace(/\/+$/, '');

/** True for /superadmin and everything under it. */
export function isSuperAdminPath(pathname) {
  const p = clean(pathname);
  return p === SUPER_ROOT || p.startsWith(`${SUPER_ROOT}/`);
}

/** 'login' | 'gym' | 'register' | 'set-password' | 'forgot' | 'home'. /superadmin and unknown pages open the dashboard (or the login, when signed out). */
export function superPage(pathname) {
  const p = clean(pathname);
  if (p === SUPER_PATHS.login) return 'login';
  if (p === SUPER_PATHS.register) return 'register';
  if (p === SUPER_PATHS.gym) return 'gym';
  if (p === SUPER_PATHS.setPassword) return 'set-password';
  if (p === SUPER_PATHS.forgot) return 'forgot';
  return 'home';
}

async function call(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  let data = {};
  try { data = await res.json(); } catch { /* non-JSON response */ }
  return { status: res.status, data };
}

const post = (body) => call('/api/superadmin', { method: 'POST', body: JSON.stringify(body) });
const offline = { error: "Can't reach the server. Check your connection and try again." };

/** The signed-in owner's username, or null. Throws if the server can't be reached. */
export async function fetchOwner() {
  const { status, data } = await call('/api/superadmin');
  if (status === 200 && data.user) return data.user;
  if (status === 401) return null;
  throw new Error(data.error || 'Could not check your session.');
}

/** { user } or { error }. */
export async function ownerLogin(username, password) {
  try {
    const { status, data } = await post({ action: 'login', username, password });
    return status === 200 && data.user ? { user: data.user } : { error: data.error || 'Could not sign in. Please try again.' };
  } catch {
    return offline;
  }
}

export async function ownerLogout() {
  try { await post({ action: 'logout' }); } catch { /* ignore */ }
}

/** { ok: true } or { error }. Chooses the password with the token from the invitation email. */
export async function setOwnerPassword(token, password) {
  try {
    const { status, data } = await post({ action: 'set-password', token, password });
    return status === 200 ? { ok: true } : { error: data.error || 'Could not save the password. Please try again.' };
  } catch {
    return offline;
  }
}

/** { message } or { error }. Asks for a reset link; the answer is the same whether or not the email is a super admin's. */
export async function forgotOwnerPassword(email) {
  try {
    const { status, data } = await post({ action: 'forgot', email });
    return status === 200 ? { message: data.message } : { error: data.error || 'Could not send the reset link. Please try again.' };
  } catch {
    return offline;
  }
}

/** { gyms, totals } or { error, signedOut? }. */
export async function fetchGyms() {
  try {
    const { status, data } = await call('/api/superadmin?view=gyms');
    if (status === 200) return data;
    return { error: data.error || 'Could not load your gyms.', signedOut: status === 401 };
  } catch {
    return offline;
  }
}

/** One gym's details (see gymDetail in the server), or { error, signedOut? }. */
export async function fetchGym(name) {
  try {
    const { status, data } = await call(`/api/superadmin?view=gym&name=${encodeURIComponent(name)}`);
    if (status === 200 && data.username) return data;
    return { error: data.error || 'Could not load this gym.', signedOut: status === 401 };
  } catch {
    return offline;
  }
}

/** { username, autoAllowed } or { error, signedOut? }. */
export async function setGymAutoSms(username, on) {
  try {
    const { status, data } = await post({ action: 'auto-sms', username, on });
    if (status === 200 && data.username) return data;
    return { error: data.error || 'Could not save. Please try again.', signedOut: status === 401 };
  } catch {
    return offline;
  }
}

/** { username, warning } or { error, signedOut? }. */
export async function removeGym(username, confirm) {
  try {
    const { status, data } = await post({ action: 'remove', username, confirm });
    if (status === 200 && data.username) return data;
    return { error: data.error || 'Could not remove the gym. Please try again.', signedOut: status === 401 };
  } catch {
    return offline;
  }
}

/** { user } or { error }. */
export async function registerGym({ username, email, password }) {
  try {
    const { status, data } = await post({ action: 'register', username, email, password });
    if (status === 201 && data.user) return { user: data.user };
    return { error: data.error || 'Could not register the gym. Please try again.', signedOut: status === 401 };
  } catch {
    return offline;
  }
}
