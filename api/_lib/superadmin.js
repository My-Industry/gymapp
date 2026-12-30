// The application owner's console ("super admin"). It is NOT a gym account:
//   - super admins are made with `npm run create-superadmin` (scripts/create-superadmin.mjs), never by signing
//     up: the script emails a one-time link and they choose their password on /superadmin/set-password. They are
//     kept in their own "Super Admins" tab (see accounts.js). Optionally one more login can live in the server's
//     environment (SUPERADMIN_USER + SUPERADMIN_PASSWORD_HASH);
//   - its cookie is a different cookie, signed with a different key derived from AUTH_SECRET, so a gym's
//     session can never be used here and an owner session can never be used as a gym.
//
// Files/folders starting with "_" inside /api are NOT exposed as endpoints by Vercel.

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { burnTime, normalizeUsername, parseCookies, readConfig, roleOf, verifyPassword } from './auth.js';
import { storeFor as gymStoreFor } from './userStore.js';
import { staffStoreFor } from './staff.js';
import { todayInIndia } from '../../src/lib/monthly.js';
import { memberStatus } from '../../src/lib/members.js';
import { SheetsError, getStore } from './sheets.js';
import { USERNAME_RULE, validateEmail } from './signup.js';
import { hashToken } from './resetToken.js';
import { sendSuperAdminInviteEmail, sendSuperAdminResetEmail } from './mailer.js';

export const SUPER_COOKIE = 'gym_superadmin';
export const SUPER_SESSION_SECONDS = 12 * 60 * 60; // 12 hours: the owner signs in again each day
export const INVITE_HOURS = 48; // how long the emailed set-password link works
export const RESET_MINUTES = 60; // how long a "forgot password" link works
const RESET_WAIT_MS = 60_000; // one reset email per super admin per minute

const LIMIT = 4; // gym sheets read at the same time

// ---- config & login --------------------------------------------------------

/** { ok, secret, envUser, envHash }. The environment login is optional; super admins in the sheet are the normal way. */
export function readSuperConfig(env = process.env) {
  const secret = String(env.AUTH_SECRET || '');
  return {
    ok: secret.length >= 32,
    secret,
    envUser: normalizeUsername(env.SUPERADMIN_USER),
    envHash: String(env.SUPERADMIN_PASSWORD_HASH || '').trim(),
  };
}

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

const isEnvOwner = (config, name) => Boolean(config.envUser && config.envHash && safeEqual(name, config.envUser));

/**
 * The canonical username for a correct username + password, otherwise null. `accounts` may be null.
 * A wrong username takes as long as a wrong password (no hint about which usernames exist).
 */
export async function authenticateSuper(config, accounts, username, password) {
  const name = normalizeUsername(username);
  const pw = String(password ?? '');
  if (isEnvOwner(config, name)) return verifyPassword(pw, config.envHash) ? name : null;
  const admin = accounts && name ? await accounts.findActiveSuperAdmin(name) : null;
  if (!admin) { burnTime(pw); return null; }
  return verifyPassword(pw, admin.hash) ? admin.username : null;
}

// ---- session token ---------------------------------------------------------

const keyFor = (secret) => createHmac('sha256', secret).update('gym-manager:superadmin').digest();
const sign = (payload, secret) => createHmac('sha256', keyFor(secret)).update(payload).digest('base64url');

export function createSuperToken(user, secret, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({
    u: user, r: 'superadmin', exp: Math.floor(now / 1000) + SUPER_SESSION_SECONDS,
  })).toString('base64url');
  return `${payload}.${sign(payload, secret)}`;
}

/** The username inside a valid, unexpired owner token — otherwise null. */
export function verifySuperToken(token, secret, now = Date.now()) {
  if (typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot < 1) return null;
  const payload = token.slice(0, dot);
  if (!safeEqual(token.slice(dot + 1), sign(payload, secret))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (data.r !== 'superadmin' || typeof data.u !== 'string' || typeof data.exp !== 'number') return null;
    return data.exp * 1000 > now ? data.u : null;
  } catch {
    return null;
  }
}

export function superCookie(token, { secure, maxAge = SUPER_SESSION_SECONDS }) {
  // Strict: the cookie is never sent with a request that starts on another site.
  const attrs = [`${SUPER_COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAge}`];
  if (secure) attrs.push('Secure');
  return attrs.join('; ');
}

/** { user } when the request carries a valid owner cookie of someone who is still a super admin, else null. */
export async function getSuperSession(req, accounts, env = process.env) {
  const config = readSuperConfig(env);
  if (!config.ok) return null;
  const user = verifySuperToken(parseCookies(req.headers?.cookie)[SUPER_COOKIE], config.secret);
  if (!user) return null;
  if (isEnvOwner(config, user)) return { user };
  try {
    return accounts && (await accounts.findActiveSuperAdmin(user)) ? { user } : null; // removing the row signs them out
  } catch (err) {
    console.error(err.message);
    return null;
  }
}

// ---- inviting a super admin ------------------------------------------------

/** A problem the person running the script can fix; its message is safe to print. */
export class InviteError extends Error {}

/**
 * Adds a super admin (or, for an existing one, with `resend`) and emails them a one-time link to choose a
 * password. Used by scripts/create-superadmin.mjs. Returns { username, email, created }.
 * If the email can't be sent the link is withdrawn, so nothing is left lying around unsent.
 */
export async function inviteSuperAdmin({ accounts, username, email, baseUrl, resend = false, now = Date.now(), send = sendSuperAdminInviteEmail }) {
  const name = normalizeUsername(username);
  if (!USERNAME_RULE.test(name)) {
    throw new InviteError('Username must be 3–32 characters: letters, numbers, dot, dash or underscore.');
  }
  const mail = validateEmail(email);
  if (mail.error) throw new InviteError(mail.error);
  const base = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(base)) {
    throw new InviteError('Where is the site? Set APP_URL (e.g. https://gym.example.com), or pass --url.');
  }
  if (!accounts) throw new InviteError('The accounts sheet is not set up (GOOGLE_SHEET_ID_server and the Google service account).');

  const all = await accounts.listSuperAdmins();
  const existing = all.find((a) => a.username === name);
  if ((existing && existing.email !== mail.email) || all.some((a) => a.email === mail.email && a.username !== name)) {
    throw new InviteError('That username or email already belongs to a different super admin.');
  }
  if (existing?.hash && !resend) {
    throw new InviteError(`"${name}" is already a super admin with a password. To send them a new link anyway (e.g. they forgot it), add --resend.`);
  }

  if (!existing) await accounts.addSuperAdmin({ username: name, email: mail.email });
  const token = randomBytes(32).toString('base64url');
  await accounts.setSuperInvite(name, hashToken(token), now + INVITE_HOURS * 3600 * 1000);
  try {
    const link = `${base}/superadmin/set-password?token=${token}`;
    const result = await send({ to: mail.email, username: name, link, hours: INVITE_HOURS });
    if (!result?.sent) throw new InviteError('Email is not set up (MAIL_USER and MAIL_APP_PASSWORD), so nothing was sent.');
  } catch (err) {
    await accounts.setSuperInvite(name, '', 0).catch(() => {});
    if (err instanceof InviteError) throw err;
    throw new InviteError(`The email could not be sent: ${err.message}`);
  }
  return { username: name, email: mail.email, created: !existing };
}

// ---- forgot password -------------------------------------------------------

const recentResets = new Map(); // username -> when the last reset email was made (per server instance)
export const clearResetThrottleForTests = () => recentResets.clear();

/**
 * "Forgot password" for a super admin. Looks the email up and, when it belongs to one, emails a one-time link
 * (the same /superadmin/set-password page the invitation uses; one use, valid RESET_MINUTES). Returns { sent }.
 * Nothing it returns or throws for an unknown email differs from a known one, so the answer never says which
 * addresses are super admins. If the email can't be sent the link is withdrawn. Throws when the sheet or the
 * mail server can't be reached (that is not about the address).
 */
export async function requestSuperReset({ accounts, email, baseUrl, now = Date.now(), send = sendSuperAdminResetEmail }) {
  const mail = validateEmail(email);
  if (mail.error) throw new InviteError(mail.error);
  const base = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(base)) throw new Error('APP_URL is not set, so the link cannot be made.');

  const admin = (await accounts.listSuperAdmins()).find((a) => a.email === mail.email);
  if (!admin) return { sent: false };
  for (const [name, at] of recentResets) if (now - at >= RESET_WAIT_MS) recentResets.delete(name);
  if (recentResets.has(admin.username)) return { sent: false }; // a link was just sent; ignore rapid repeats
  recentResets.set(admin.username, now);

  const token = randomBytes(32).toString('base64url');
  await accounts.setSuperInvite(admin.username, hashToken(token), now + RESET_MINUTES * 60_000); // replaces any older link
  try {
    const result = await send({ to: admin.email, username: admin.username, link: `${base}/superadmin/set-password?token=${token}`, minutes: RESET_MINUTES });
    if (!result?.sent) throw new Error('Email is not set up.');
  } catch (err) {
    recentResets.delete(admin.username);
    await accounts.setSuperInvite(admin.username, '', 0).catch(() => {});
    throw err;
  }
  return { sent: true };
}

// ---- the gyms --------------------------------------------------------------

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

const hasOwnSheet = (a) => Boolean(a.keyEnc && a.serviceEmail && a.sheetLink);

/** Every gym account: each gym is one admin account. */
async function gymAccounts(env, accounts) {
  const byName = new Map();
  for (const a of await accounts.list()) byName.set(a.username, a);

  // Accounts kept in AUTH_USERS count too (the environment wins over the sheet, as it does at sign in).
  const config = readConfig(env);
  if (config.ok) {
    for (const name of config.users.keys()) {
      const row = byName.get(name) || { username: name, email: '', createdAt: '', serviceEmail: '', keyEnc: '', sheetLink: '' };
      byName.set(name, { ...row, role: roleOf(config, name) });
    }
  }
  return [...byName.values()].filter((a) => a.role === 'admin');
}

/**
 * Everything the console shows about one gym, or null when there is no such gym. Counts only: no member's or
 * staff member's personal details. A part that can't be read is null (with the reason in `errors`).
 */
export async function gymDetail(env, accounts, username, deps = {}) {
  const account = (await gymAccounts(env, accounts)).find((a) => a.username === normalizeUsername(username));
  if (!account) return null;
  const gym = account.username;
  const storeFor = deps.storeFor || ((user) => gymStoreFor({ user }, env));
  const staffStore = deps.staffStore || ((user) => staffStoreFor(user, env));
  const today = deps.today || todayInIndia();

  const errors = [];
  const part = async (read) => {
    try {
      return await read();
    } catch (err) {
      if (!errors.includes(err.message)) errors.push(err.message);
      return null;
    }
  };

  const members = await part(async () => {
    const counts = { total: 0, active: 0, expiring: 0, expired: 0, inactive: 0 };
    for (const m of await (await storeFor(gym)).list()) {
      counts.total += 1;
      counts[m.inactive ? 'inactive' : memberStatus(m, today).key] += 1;
    }
    return counts;
  });

  // One at a time: the first read makes a missing tab.
  const store = await part(() => staffStore(gym));
  const sms = store && await part(() => store.countSms(gym, today.slice(0, 7)));
  const auto = store && await part(async () => {
    const { autoBefore, autoAfter } = await store.getSmsSettings(gym);
    return { autoBefore, autoAfter };
  });
  const staff = store && await part(async () => (await store.listStaff(gym)).length);
  const autoAllowed = await part(async () => (await accounts.listAutoSmsGyms()).includes(gym));

  return {
    username: gym, email: account.email, createdAt: account.createdAt,
    storage: hasOwnSheet(account) ? 'own' : 'default',
    members, sms, auto, autoAllowed, staff, errors,
    removable: !readConfig(env).users?.has(gym), // an AUTH_USERS account only goes when the environment changes
  };
}

// ---- automatic SMS ---------------------------------------------------------

/** Allows (or stops) one gym sending automatic SMS. Returns { username, autoAllowed }, or null when there is no such gym. */
export async function setGymAutoSms(env, accounts, username, on) {
  const account = (await gymAccounts(env, accounts)).find((a) => a.username === normalizeUsername(username));
  if (!account) return null;
  await accounts.setAutoSms(account.username, on);
  return { username: account.username, autoAllowed: on };
}

// ---- removing a gym --------------------------------------------------------

/**
 * Takes a gym out of the app: its account, staff logins, notices, door machines and reset links. The members'
 * data in its Google Sheet is NOT touched. Returns { username, warning }, or null when there is no such gym.
 * Throws SheetsError for an AUTH_USERS account, which can only be removed from the server's environment.
 */
export async function removeGym(env, accounts, username, deps = {}) {
  const account = (await gymAccounts(env, accounts)).find((a) => a.username === normalizeUsername(username));
  if (!account) return null;
  const gym = account.username;
  if (readConfig(env).users?.has(gym)) {
    throw new SheetsError('conflict',
      `"${gym}" is set up in AUTH_USERS on the server. Remove it there (your hosting settings), not here.`, 409);
  }

  // Before the account goes: the gym's own sheet is found through it. Staff and notices are matched by gym
  // name, so a later gym with the same username must not inherit them.
  let warning = '';
  try {
    const store = await (deps.staffStore || ((user) => staffStoreFor(user, env)))(gym);
    for (const person of await store.listStaff(gym)) await store.removeStaff(gym, person.username);
    for (const notice of await store.listNotices(gym)) await store.removeNotice(gym, notice.createdAt);
  } catch (err) {
    console.error(err.message);
    if (err.code !== 'not-configured') {
      warning = `Its staff logins and notices couldn't be cleared (${err.message}). Don't register "${gym}" again until they are removed from the sheet.`;
    }
  }
  for (const device of await accounts.listDevices()) {
    if (device.username === gym) await accounts.removeDevice(device.serial, gym);
  }
  await accounts.removeReset(gym);
  await accounts.setAutoSms(gym, false); // a later gym with the same username must not inherit it
  await accounts.removeAccount(gym);
  return { username: gym, warning };
}

/**
 * Every gym (each gym is one admin account) with the number of students in its sheet.
 *   storage 'own'     -> the gym connected its own Google Sheet (Profile -> Google Sheets)
 *   storage 'default' -> it uses the server's default sheet, which every such gym shares, so that
 *                        sheet is read once and counted once in the total.
 * One unreadable sheet never fails the page: that gym just gets `members: null` and an `error`.
 * `deps` lets tests swap in fakes.
 */
export async function gymsOverview(env, accounts, deps = {}) {
  const storeFor = deps.storeFor || ((user) => gymStoreFor({ user }, env));
  const defaultStore = deps.defaultStore || (() => getStore(env));

  const gyms = await gymAccounts(env, accounts);

  let shared; // the default sheet is read at most once
  const sharedCount = () => {
    shared ??= Promise.resolve().then(async () => (await defaultStore()).list()).then(
      (list) => ({ members: list.length }),
      (err) => ({ members: null, error: err.message }),
    );
    return shared;
  };

  const rows = await mapLimit(gyms, LIMIT, async (a) => {
    const base = { username: a.username, email: a.email, createdAt: a.createdAt };
    if (!hasOwnSheet(a)) return { ...base, storage: 'default', ...(await sharedCount()) };
    try {
      return { ...base, storage: 'own', members: (await (await storeFor(a.username)).list()).length };
    } catch (err) {
      return { ...base, storage: 'own', members: null, error: err.message };
    }
  });

  // Newest first; accounts with no date (from AUTH_USERS) go last.
  rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || a.username.localeCompare(b.username));

  const own = rows.filter((g) => g.storage === 'own');
  const onDefault = rows.filter((g) => g.storage === 'default');
  const students = own.reduce((sum, g) => sum + (g.members ?? 0), 0) + (onDefault[0]?.members ?? 0);
  return {
    gyms: rows,
    totals: { gyms: rows.length, students, ownSheets: own.length, defaultSheet: onDefault.length },
  };
}
