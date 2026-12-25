// Members are stored in a private Google Sheet, reached through the signed-in
// /api/members endpoint. The browser keeps nothing except the one-time
// "legacy" copy from the old localStorage version (see loadLegacyMembers).

export class StorageError extends Error {
  constructor(message, { code = 'failed', unauthorized = false } = {}) {
    super(message);
    this.code = code;
    this.unauthorized = unauthorized;
  }
}

async function call(method, body, url = '/api/members') {
  let res;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new StorageError("Can't reach the server. Check your connection.", { code: 'offline' });
  }
  let data = {};
  try { data = await res.json(); } catch { /* non-JSON response */ }
  if (!res.ok) {
    throw new StorageError(data.error || `Request failed (${res.status}).`, {
      code: data.code || 'failed',
      unauthorized: res.status === 401,
    });
  }
  return data;
}

/** All members, from the sheet. Returns { members, warning? }. */
export async function loadMembers() {
  return call('GET');
}

/** The monthly records, newest month first: { months: [{ month: "Nov-2026", rows: [...] }] }. */
export async function loadHistory() {
  return call('GET', undefined, '/api/history');
}

/** One day of door-machine entries: { date, entries, people }. `date` is YYYY-MM-DD, or omitted for today. */
export async function loadAttendance(date) {
  return call('GET', undefined, `/api/door?view=attendance${date ? `&date=${encodeURIComponent(date)}` : ''}`);
}

/** The door machines registered by this gym: { devices: [{ serial, name, registeredAt, lastSeen }] }. */
export async function loadDevices() {
  return call('GET', undefined, '/api/door?view=devices');
}

/** Registers a door machine by its serial number. Returns { devices }. */
export async function addDevice(serial, name) {
  return call('POST', { serial, name }, '/api/door');
}

/** Unregisters a door machine. Returns { devices }. */
export async function removeDevice(serial) {
  return call('DELETE', undefined, `/api/door?serial=${encodeURIComponent(serial)}`);
}

/** Saves new members. Returns { members: <whole list>, skipped: [...] }. */
export async function addMembers(list) {
  return call('POST', { members: list });
}

/** Saves changes to one member (matched by id). Returns { members: <whole list> }. */
export async function updateMember(member) {
  return call('PUT', { member });
}

/** Deletes one member. Returns { members: <remaining list> }. */
export async function deleteMember(id) {
  return call('DELETE', { id });
}

/** One member's photograph: { photo: base64 JPG or '' }. */
export async function loadPhoto(id) {
  return call('GET', undefined, `/api/members?photo=${encodeURIComponent(id)}`);
}

/** Saves a member's photograph (already shrunk, see resizePhoto.js). */
export async function savePhoto(id, data) {
  return call('PUT', { photo: { id, data } });
}

/** Emails the "your plan has expired / is about to expire" reminder to one member. Returns { sent: true }. */
export async function sendReminder(id) {
  return call('POST', { id }, '/api/remind');
}

/** Sends the SMS to one member (the server picks the number and the text). Returns { sent: true }. */
export async function sendTestSms(id) {
  return call('POST', { id }, '/api/send-sms');
}

// ---- the SMS settings (Settings), kept in the gym's own sheet ------------------------------

/** { settings, autoBlocker } */
export async function getSmsSettings() {
  return call('GET', undefined, '/api/connection?sms=1');
}

export async function saveSmsSettings(settings) {
  return call('POST', settings, '/api/connection?sms=1');
}

// ---- members saved by the old localStorage version -------------------------

const LEGACY_KEY = 'gym-manager.members.v1';

export function loadLegacyMembers() {
  try {
    const parsed = JSON.parse(localStorage.getItem(LEGACY_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearLegacyMembers() {
  try { localStorage.removeItem(LEGACY_KEY); } catch { /* ignore */ }
}

// ---- the Google Sheet this gym connected (Profile -> Google Sheets) ----------

/** { connected, serviceEmail?, sheetLink?, sheetId? } - never includes the private key. */
export async function getConnection() {
  return call('GET', undefined, '/api/connection');
}

/** Tests the details against Google, then saves them. Returns { connected, ..., title }. */
export async function connectSheet({ serviceEmail, privateKey, sheetLink }) {
  return call('POST', { serviceEmail, privateKey, sheetLink }, '/api/connection');
}

export async function disconnectSheet() {
  return call('DELETE', undefined, '/api/connection');
}

// ---- the gym's staff (Profile menu -> Staff), kept in the manager's own sheet ----------------

/** { gym, staff: [{ username, name, phone, email, role, roleLabel, status: 'invited' | 'active', login, createdAt }] }. */
export async function listStaff() {
  return call('GET', undefined, '/api/connection?staff=1');
}

/** No password: the person gets an email with a link to create their own. */
export async function addStaff({ name, phone, email, role }) {
  return call('POST', { name, phone, email, role }, '/api/connection?staff=1');
}

/** `change` is { role? , resend? }: a new role, and/or a fresh "create your password" email. */
export async function updateStaff(username, change) {
  return call('PUT', { username, ...change }, '/api/connection?staff=1');
}

export async function removeStaff(username) {
  return call('DELETE', undefined, `/api/connection?staff=1&username=${encodeURIComponent(username)}`);
}

// ---- notices from management (everyone reads them; owner and managers post) --------------

/** { notices: [{ id, title, message, by, createdAt }] }, newest first. */
export async function listNotices() {
  return call('GET', undefined, '/api/connection?notices=1');
}

export async function addNotice({ title, message }) {
  return call('POST', { title, message }, '/api/connection?notices=1');
}

export async function removeNotice(id) {
  return call('DELETE', undefined, `/api/connection?notices=1&id=${encodeURIComponent(id)}`);
}
