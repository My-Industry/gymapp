// The same /api endpoints the website uses. The session is the server's httpOnly cookie, which iOS and
// Android keep for us, so the password is only ever checked on the server.
import Constants from 'expo-constants';

const DEV_PORT = 5173; // vite.config.js runs /api on the same port

/** While developing with no address set: the computer that is serving this app to the phone. */
function devServerUrl() {
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? `http://${host}:${DEV_PORT}` : '';
}

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || (__DEV__ ? devServerUrl() : ''))
  .trim()
  .replace(/\/+$/, '');

const TIMEOUT_MS = 30_000; // Google Sheets calls can take a few seconds

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'failed' } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.unauthorized = status === 401;
  }
}

async function call(path, method = 'GET', body) {
  if (!API_URL) {
    throw new ApiError('No server address is set. Add EXPO_PUBLIC_API_URL to mobile/.env.', { code: 'no-server' });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res;
  let data = null;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    try { data = await res.json(); } catch { /* not a JSON answer */ }
  } catch {
    throw new ApiError(`Can't reach the server at ${API_URL}. Check your connection.`, { code: 'offline' });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    throw new ApiError(data?.error || `Request failed (${res.status}).`, { status: res.status, code: data?.code });
  }
  if (!data) throw new ApiError(`${API_URL} doesn't look like a Gym Manager server.`, { status: res.status });
  return data;
}

// ---- account ------------------------------------------------------------

/** What the server says about the signed-in person. Staff also have `gym`, `staffRole` (manager | trainer | housekeeping) and `name`. */
const toSession = (d) => ({ user: d.user, role: d.role || 'staff', gym: d.gym || '', staffRole: d.staffRole || '', name: d.name || '' });

// The app's owner (super admin) is not a gym account: it has its own endpoint and its own cookie.
const toOwner = (d) => toSession({ user: d.user, role: 'superadmin' });

/** The signed-in person (see toSession), gym account or super admin, or null. */
export async function fetchSession() {
  try {
    return toSession(await call('/api/me'));
  } catch (err) {
    if (!err.unauthorized) throw err;
  }
  try {
    return toOwner(await call('/api/superadmin'));
  } catch (err) {
    if (err.unauthorized) return null;
    throw err;
  }
}

/** One sign-in form for everyone: a gym account first, and if that is refused, a super admin. */
export async function login(username, password) {
  try {
    return toSession(await call('/api/login', 'POST', { username, password }));
  } catch (refused) {
    if (!refused.unauthorized) throw refused;
    try {
      return toOwner(await call('/api/superadmin', 'POST', { action: 'login', username, password }));
    } catch (err) {
      throw err.unauthorized ? refused : err;
    }
  }
}

/** Ends both kinds of session. */
export const logout = () => Promise.allSettled([
  call('/api/logout', 'POST'),
  call('/api/superadmin', 'POST', { action: 'logout' }),
]);
export const signup = (body) => call('/api/signup', 'POST', body);

/** Asks both kinds of account for a reset link. Neither answer says whether the email is registered. */
export async function forgotPassword(email) {
  const [gym, owner] = await Promise.allSettled([
    call('/api/forgot-password', 'POST', { email }),
    call('/api/superadmin', 'POST', { action: 'forgot', email }),
  ]);
  if (gym.status === 'fulfilled') return gym.value;
  throw gym.reason;
}

// ---- members ------------------------------------------------------------

export const loadMembers = () => call('/api/members');
export const addMembers = (members) => call('/api/members', 'POST', { members });
export const updateMember = (member) => call('/api/members', 'PUT', { member });
export const deleteMember = (id) => call('/api/members', 'DELETE', { id });
/** { photo: base64 JPG or '' } */
export const loadPhoto = (id) => call(`/api/members?photo=${encodeURIComponent(id)}`);
export const savePhoto = (id, data) => call('/api/members', 'PUT', { photo: { id, data } });
export const loadHistory = () => call('/api/history');
export const sendReminder = (id) => call('/api/remind', 'POST', { id });

/** The server picks the number and builds the text from Settings. */
export const sendSms = (id) => call('/api/send-sms', 'POST', { id });
/** { settings, autoBlocker } */
export const getSmsSettings = () => call('/api/connection?sms=1');
export const saveSmsSettings = (settings) => call('/api/connection?sms=1', 'POST', settings);

// ---- the gym's Google Sheet ---------------------------------------------

export const getConnection = () => call('/api/connection');
export const connectSheet = (details) => call('/api/connection', 'POST', details);
export const disconnectSheet = () => call('/api/connection', 'DELETE');

// ---- the door machine ---------------------------------------------------

/** One day of entries: { date, entries, people }. No date = today. */
export const loadAttendance = (date) => call(`/api/door?view=attendance${date ? `&date=${encodeURIComponent(date)}` : ''}`);
export const loadDevices = () => call('/api/door?view=devices');
export const addDevice = (serial, name) => call('/api/door', 'POST', { serial, name });
export const removeDevice = (serial) => call(`/api/door?serial=${encodeURIComponent(serial)}`, 'DELETE');

// ---- staff and notices (the gym's own sheet) ----------------------------

/** { gym, staff: [{ username, name, phone, email, role, roleLabel, status: 'invited' | 'active', login }] }. */
export const listStaff = () => call('/api/connection?staff=1');
/** No password: the person gets an email with a link to create their own. */
export const addStaff = (person) => call('/api/connection?staff=1', 'POST', person);
/** `change` is { role? , resend? }. */
export const updateStaff = (username, change) => call('/api/connection?staff=1', 'PUT', { username, ...change });
export const removeStaff = (username) => call(`/api/connection?staff=1&username=${encodeURIComponent(username)}`, 'DELETE');

export const listNotices = () => call('/api/connection?notices=1');
export const addNotice = (notice) => call('/api/connection?notices=1', 'POST', notice);
export const removeNotice = (id) => call(`/api/connection?notices=1&id=${encodeURIComponent(id)}`, 'DELETE');
