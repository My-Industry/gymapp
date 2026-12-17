// POST /api/reset-password { token, password }
// Sets a new password using the one-time link from the reset email.
// With `gym` too it is a staff member opening the "create your password" link a manager sent them:
//   POST /api/reset-password { token, password, gym } -> { ok: true, login }   (login = what they type to sign in)

import { hashPassword, readBody, sendJson } from './_lib/auth.js';
import { getAccountStore } from './_lib/accounts.js';
import { passwordProblem } from '../src/lib/password.js';
import { hashToken } from './_lib/resetToken.js';
import { staffStoreOfGym } from './_lib/staff.js';

const BAD_LINK = 'This reset link is invalid or has expired. Please request a new one.';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const accounts = getAccountStore();
  if (!accounts) return sendJson(res, 503, { error: "Password reset isn't available on this server yet." });

  const { token, password, gym } = readBody(req);
  if (gym !== undefined) return acceptInvite(res, { token, password, gym });
  const pw = String(password ?? '');
  const weak = passwordProblem(pw);
  if (weak) return sendJson(res, 400, { error: weak });
  if (typeof token !== 'string' || token.length < 20 || token.length > 200) return sendJson(res, 400, { error: BAD_LINK });

  try {
    const reset = await accounts.findReset(hashToken(token));
    if (!reset) return sendJson(res, 400, { error: BAD_LINK });
    await accounts.markResetUsed(reset); // first, so the link can't be used twice
    await accounts.setPassword(reset.username, hashPassword(pw));
    return sendJson(res, 200, { ok: true });
  } catch (err) {
    if (err.code === 'not-found-account') return sendJson(res, 400, { error: BAD_LINK });
    console.error(err.message);
    return sendJson(res, 503, { error: "Couldn't change the password right now. Please try again in a moment." });
  }
}

const BAD_INVITE = 'This link is invalid or has expired. Ask your manager to send you a new one.';

/** A staff member chooses their password with the emailed link. The link is the proof; it works once. */
async function acceptInvite(res, { token, password, gym }) {
  const pw = String(password ?? '');
  const weak = passwordProblem(pw);
  if (weak) return sendJson(res, 400, { error: weak });
  if (typeof token !== 'string' || token.length < 20 || token.length > 200 || typeof gym !== 'string') {
    return sendJson(res, 400, { error: BAD_INVITE });
  }
  try {
    const store = await staffStoreOfGym(gym);
    const name = gym.trim().toLowerCase();
    const person = store ? await store.findStaffInvite(name, hashToken(token)) : null;
    if (!person) return sendJson(res, 400, { error: BAD_INVITE });
    await store.setStaffPassword(name, person.username, hashPassword(pw)); // also uses the link up
    return sendJson(res, 200, { ok: true, login: `${person.username}@${name}` });
  } catch (err) {
    console.error(err.message);
    return sendJson(res, 503, { error: "Couldn't save the password right now. Please try again in a moment." });
  }
}
