// The application owner's console. ONE function on purpose (Vercel's free plan allows 12 in total).
//   GET  /api/superadmin              -> { user }                       (is the owner signed in?)
//   GET  /api/superadmin?view=gyms    -> { gyms, totals }               (every gym + its student count)
//   GET  /api/superadmin?view=gym&name=x -> one gym: members by status, staff, SMS sent (counts only)
//   POST /api/superadmin  { action: 'remove', username, confirm } -> { username, warning }   (confirm = the gym's name again)
//   POST /api/superadmin  { action: 'auto-sms', username, on } -> { username, autoAllowed }   (may this gym send automatic SMS)
//   POST /api/superadmin  { action: 'login',    username, password }  -> { user }
//   POST /api/superadmin  { action: 'logout' }                        -> { ok: true }
//   POST /api/superadmin  { action: 'register', username, email, password } -> { user }   (a new gym)
//   POST /api/superadmin  { action: 'forgot', email } -> { ok: true }   (emails a reset link if the address is a super admin's;
//        the answer is the same for any address)
//   POST /api/superadmin  { action: 'set-password', token, password } -> { ok: true }
//        (the link emailed by `npm run create-superadmin`; one use, expires after 48 hours)
// Everything except login and set-password needs the owner cookie (see _lib/superadmin.js).

import { hashPassword, isSecureRequest, normalizeUsername, parseUsers, readBody, sendJson } from './_lib/auth.js';
import { getAccountStore } from './_lib/accounts.js';
import { validateEmail, validateNewUser } from './_lib/signup.js';
import {
  InviteError, authenticateSuper, createSuperToken, getSuperSession, gymDetail, gymsOverview, removeGym, readSuperConfig, requestSuperReset, setGymAutoSms, superCookie,
} from './_lib/superadmin.js';
import { appBaseUrl, hashToken } from './_lib/resetToken.js';
import { mailConfigured } from './_lib/mailer.js';
import { passwordProblem } from '../src/lib/password.js';

const FAIL_DELAY_MS = 500; // slows down password guessing

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const config = readSuperConfig(process.env);
  const accounts = getAccountStore();
  if (!config.ok || (!accounts && !(config.envUser && config.envHash))) {
    return sendJson(res, 503, {
      error: 'The super admin login is not set up on the server yet (AUTH_SECRET and the accounts sheet; then run: npm run create-superadmin).',
    });
  }
  const secure = isSecureRequest(req);

  if (req.method === 'POST') {
    const body = readBody(req);

    if (body.action === 'login') {
      let user;
      try {
        user = await authenticateSuper(config, accounts, body.username, body.password);
      } catch (err) {
        console.error(err.message);
        return sendJson(res, 503, { error: "Can't reach the accounts sheet right now. Please try again in a moment." });
      }
      if (!user) {
        await new Promise((r) => setTimeout(r, FAIL_DELAY_MS));
        return sendJson(res, 401, { error: 'Incorrect username or password.' });
      }
      res.setHeader('Set-Cookie', superCookie(createSuperToken(user, config.secret), { secure }));
      return sendJson(res, 200, { user });
    }

    if (body.action === 'set-password') return setPassword(res, accounts, body);
    if (body.action === 'forgot') return forgot(req, res, accounts, body);

    if (body.action === 'logout') {
      res.setHeader('Set-Cookie', superCookie('', { secure, maxAge: 0 }));
      return sendJson(res, 200, { ok: true });
    }
  }

  const session = await getSuperSession(req, accounts);
  if (!session) return sendJson(res, 401, { user: null, error: 'Please sign in again.' });

  try {
    if (req.method === 'GET') {
      const query = new URL(req.url || '/', 'http://localhost').searchParams;
      const view = query.get('view');
      if (view !== 'gyms' && view !== 'gym') return sendJson(res, 200, { user: session.user });
      if (!accounts) return sendJson(res, 503, { error: 'The accounts sheet is not set up on the server yet (GOOGLE_SHEET_ID_server).' });
      if (view === 'gym') {
        const gym = await gymDetail(process.env, accounts, query.get('name'));
        return gym ? sendJson(res, 200, gym) : sendJson(res, 404, { error: 'That gym no longer exists.' });
      }
      return sendJson(res, 200, await gymsOverview(process.env, accounts));
    }

    if (readBody(req).action === 'register') return await registerGym(res, accounts, readBody(req));
    if (readBody(req).action === 'remove') return await remove(res, accounts, readBody(req));
    if (readBody(req).action === 'auto-sms') return await autoSms(res, accounts, readBody(req));
    return sendJson(res, 400, { error: 'Unknown request.' });
  } catch (err) {
    console.error(err.message);
    return sendJson(res, err.status && err.status < 600 ? err.status : 500, {
      error: err.code ? err.message : 'Server error',
    });
  }
}

/** Turns automatic SMS on or off for one gym. */
async function autoSms(res, accounts, { username, on }) {
  if (!accounts) return sendJson(res, 503, { error: 'The accounts sheet is not set up on the server yet (GOOGLE_SHEET_ID_server).' });
  if (typeof on !== 'boolean') return sendJson(res, 400, { error: 'Unknown request.' });
  const saved = await setGymAutoSms(process.env, accounts, username, on);
  return saved ? sendJson(res, 200, saved) : sendJson(res, 404, { error: 'That gym no longer exists.' });
}

/** Takes a gym out of the app. */
async function remove(res, accounts, { username, confirm }) {
  if (!accounts) return sendJson(res, 503, { error: 'The accounts sheet is not set up on the server yet (GOOGLE_SHEET_ID_server).' });
  const name = normalizeUsername(username);
  if (!name || normalizeUsername(confirm) !== name) return sendJson(res, 400, { error: "Type the gym's username to confirm." });
  const removed = await removeGym(process.env, accounts, name);
  return removed ? sendJson(res, 200, removed) : sendJson(res, 404, { error: 'That gym no longer exists.' });
}

/** Creates a gym: an admin account in the accounts sheet, ready to sign in. */
async function registerGym(res, accounts, { username, email, password }) {
  const problem = validateNewUser(username, password);
  if (problem) return sendJson(res, 400, { error: problem });
  const mail = validateEmail(email);
  if (mail.error) return sendJson(res, 400, { error: mail.error });

  const name = normalizeUsername(username);
  if (parseUsers(process.env.AUTH_USERS).has(name)) return sendJson(res, 409, { error: 'That username is already taken.' });

  if (!accounts) return sendJson(res, 503, { error: 'The accounts sheet is not set up on the server yet (GOOGLE_SHEET_ID_server).' });

  try {
    await accounts.add({ username: name, hash: hashPassword(password), email: mail.email, role: 'admin' });
  } catch (err) {
    if (err.code === 'conflict') return sendJson(res, 409, { error: err.message });
    throw err;
  }
  return sendJson(res, 201, { user: name, email: mail.email });
}

const BAD_LINK = 'This link is invalid or has expired. Ask for a new one (npm run create-superadmin -- --resend ...).';

/** Chooses a password with the one-time link from the invitation email. Needs no cookie: the link is the proof. */
async function setPassword(res, accounts, { token, password }) {
  if (!accounts) return sendJson(res, 503, { error: "Setting a password isn't available on this server yet." });
  const weak = passwordProblem(String(password ?? ''));
  if (weak) return sendJson(res, 400, { error: weak });
  if (typeof token !== 'string' || token.length < 20 || token.length > 200) return sendJson(res, 400, { error: BAD_LINK });

  try {
    const admin = await accounts.findSuperInvite(hashToken(token));
    if (!admin) return sendJson(res, 400, { error: BAD_LINK });
    await accounts.setSuperPassword(admin.username, hashPassword(String(password)));
    return sendJson(res, 200, { ok: true });
  } catch (err) {
    console.error(err.message);
    return sendJson(res, 503, { error: "Couldn't save the password right now. Please try again in a moment." });
  }
}

const FORGOT_OK = { ok: true, message: 'If that email belongs to a super admin, a link to reset the password is on its way. It works for one hour.' };

/** "Forgot password": always the same answer for any valid address, so it can't be used to find out who is a super admin. */
async function forgot(req, res, accounts, { email }) {
  if (!accounts) return sendJson(res, 503, { error: "Password reset isn't available on this server yet." });
  if (!mailConfigured()) return sendJson(res, 503, { error: "Email isn't set up on this server (MAIL_USER and MAIL_APP_PASSWORD), so a reset link can't be sent." });
  try {
    await requestSuperReset({ accounts, email, baseUrl: appBaseUrl(process.env, req) });
    return sendJson(res, 200, FORGOT_OK);
  } catch (err) {
    if (err instanceof InviteError) return sendJson(res, 400, { error: err.message });
    console.error(err.message);
    return sendJson(res, 503, { error: "Couldn't send the reset link right now. Please try again in a moment." });
  }
}
