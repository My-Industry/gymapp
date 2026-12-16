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

/** { user, role } for the signed-in person, or null. */
export async function fetchSession() {
  try {
    const data = await call('/api/me');
    return { user: data.user, role: data.role || 'staff' };
  } catch (err) {
    if (err.unauthorized) return null;
    throw err;
  }
}

export async function login(username, password) {
  const data = await call('/api/login', 'POST', { username, password });
  return { user: data.user, role: data.role || 'staff' };
}

export const logout = () => call('/api/logout', 'POST');
export const signup = (body) => call('/api/signup', 'POST', body);
export const forgotPassword = (email) => call('/api/forgot-password', 'POST', { email });

// ---- members ------------------------------------------------------------

export const loadMembers = () => call('/api/members');
export const addMembers = (members) => call('/api/members', 'POST', { members });
export const updateMember = (member) => call('/api/members', 'PUT', { member });
export const deleteMember = (id) => call('/api/members', 'DELETE', { id });
export const loadHistory = () => call('/api/history');
export const sendReminder = (id) => call('/api/remind', 'POST', { id });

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
