// A gym's staff logins. The manager (admin) creates them in Profile; they are kept in a "Staff" tab of the
// MANAGER'S OWN sheet (the one connected in Profile, or the default sheet when none is connected), never in
// the server sheet. That sheet also holds the gym's members, so the manager can see (and remove) their staff there.
//
// The manager enters a person's name, phone, email and role. The server picks their username and emails them a
// one-time link to create their own password (the manager never sees or sets it).
//
// A staff member signs in with "<staff username>@<gym username>" (e.g. ravi.kumar@irongym). The part after the @
// says which gym's sheet to look in; the server sheet only tells us where that sheet is. "@" is not allowed in
// usernames (see USERNAME_RULE), so the two kinds of login can never be mixed up.
//
// Roles:  manager      full access, same as the gym owner (members, records, attendance, notices, Settings, staff)
//         trainer      the member list: name, ID, whether active, and package. Nothing else.
//         housekeeping the member list (name, ID, whether active) and the notices posted by management
//
// Files/folders starting with "_" inside /api are NOT exposed as endpoints by Vercel.

import { burnTime, normalizeUsername, readConfig, verifyPassword } from './auth.js';
import { USERNAME_RULE } from './signup.js';
import { createAccountStore, getAccountStore } from './accounts.js';
import { SheetsError, readSheetConfig } from './sheets.js';
import { ownConnection } from './userStore.js';
import { DEFAULT_PACKAGE, memberStatus } from '../../src/lib/members.js';

const MAX_STORES = 50;
const stores = new Map(); // fingerprint -> staff store (keeps its short-lived cache between requests)

export const STAFF_ROLES = { manager: 'Manager', trainer: 'Trainer', housekeeping: 'House Keeping' };
export const roleLabel = (role) => STAFF_ROLES[role] || '';

/** The owner and a Manager can do everything; other staff only see the short member list (see staffView). */
export const hasFullAccess = (session) => !session?.staffRole || session.staffRole === 'manager';

/**
 * What staff who are not managers may know about members. Built here, on the server, so fees, dates, phone numbers
 * and the rest never reach their phone or browser. A new field is hidden unless it is added here.
 */
export const staffView = (members, session, today) => members.map((m) => ({
  id: m.id,
  name: m.name,
  active: !m.inactive && memberStatus(m, today).key !== 'expired',
  ...(session.staffRole === 'trainer' && { gymPackage: m.gymPackage || DEFAULT_PACKAGE }),
}));

/** { user, role, gym, staffRole } for a staff row. A Manager gets the 'admin' role, so Settings etc. open for them. */
const sessionOf = (x, gym) => ({
  user: `${x.username}@${gym}`, role: x.role === 'manager' ? 'admin' : 'staff', gym, staffRole: x.role, name: x.name,
});

/** A free username made from a person's name: "Ravi Kumar" -> ravi.kumar, then ravi.kumar2 ... */
export function uniqueUsername(name, taken) {
  let base = String(name ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 26);
  if (base.length < 3) base = `staff${base}`;
  let candidate = base;
  for (let n = 2; taken.has(candidate) || !USERNAME_RULE.test(candidate); n += 1) candidate = `${base}${n}`;
  return candidate;
}

let override; // tests only: (gym) => staff store
export function setStaffStoreForTests(fn) { override = fn; }

/** "ravi@irongym" -> { staff: 'ravi', gym: 'irongym' }; a plain username -> null. */
export function splitStaffLogin(login) {
  const text = normalizeUsername(login);
  const at = text.indexOf('@');
  if (at < 1 || at === text.length - 1 || text.indexOf('@', at + 1) !== -1) return null;
  return { staff: text.slice(0, at), gym: text.slice(at + 1) };
}

/** The store that reads and writes this gym's Staff tab, in the gym's own sheet. Throws SheetsError when there is none. */
export async function staffStoreFor(gym, env = process.env) {
  if (override) return override(gym);
  const own = await ownConnection(gym, env);
  let fingerprint;
  let config;
  if (own) {
    ({ fingerprint, config } = own);
  } else {
    config = readSheetConfig(env);
    if (!config.ok) {
      throw new SheetsError('not-configured',
        'No Google Sheet is connected yet. Connect your Google Sheet in Profile first.', 503);
    }
    fingerprint = `default|${config.email}|${config.sheetId}|${config.key.length}`;
  }
  if (!stores.has(fingerprint)) {
    if (stores.size >= MAX_STORES) stores.clear();
    stores.set(fingerprint, createAccountStore(config));
  }
  return stores.get(fingerprint);
}

/** True when `gym` is a real gym (an admin account in the server sheet, or in AUTH_USERS). */
async function gymExists(gym, env, config) {
  if (config.users?.has(gym)) return config.admins.has(gym);
  const accounts = getAccountStore(env);
  const account = accounts ? await accounts.findByUsername(gym) : null;
  return account?.role === 'admin';
}

/**
 * Checks "staff@gym" + password. Returns { user, role, gym, staffRole } or null when wrong. Throws if a sheet
 * can't be reached. `user` stays the full login, so the session cookie says exactly who signed in.
 */
export async function authenticateStaff(env, login, password, config) {
  const parts = splitStaffLogin(login);
  const pw = String(password ?? '');
  if (!parts) return null;
  const staff = (await gymExists(parts.gym, env, config)) ? await (await staffStoreFor(parts.gym, env)).findStaff(parts.gym, parts.staff) : null;
  if (!staff?.hash) {
    burnTime(pw); // a wrong gym or username takes as long as a wrong password
    return null;
  }
  return verifyPassword(pw, staff.hash) ? sessionOf(staff, parts.gym) : null;
}

/** The session for a staff cookie ("staff@gym"), or null when the gym or the staff member is gone. */
export async function staffSession(env, login, config) {
  const parts = splitStaffLogin(login);
  if (!parts || !(await gymExists(parts.gym, env, config))) return null;
  const staff = await (await staffStoreFor(parts.gym, env)).findStaff(parts.gym, parts.staff);
  return staff?.hash ? sessionOf(staff, parts.gym) : null;
}

/** The staff store of `gym` when that gym exists, else null (used by the emailed link, which carries the gym's name). */
export async function staffStoreOfGym(gym, env = process.env) {
  const config = readConfig(env);
  const name = normalizeUsername(gym);
  if (!config.ok || !name || !(await gymExists(name, env, config))) return null;
  return staffStoreFor(name, env);
}
