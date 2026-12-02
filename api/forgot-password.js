// POST /api/forgot-password { email }
// Creates a one-time reset link (valid 1 hour) and hands it to the mailer. The answer is always the
// same, whether or not the email has an account, so this can't be used to find out who is registered.

import { randomBytes } from 'node:crypto';
import { readBody, sendJson } from './_lib/auth.js';
import { getAccountStore } from './_lib/accounts.js';
import { validateEmail } from './_lib/signup.js';
import { mailConfigured, sendPasswordResetEmail } from './_lib/mailer.js';
import { RESET_MINUTES, hashToken, resetLink } from './_lib/resetToken.js';

const REPEAT_WAIT_MS = 60_000; // ignore a second request from the same account within a minute
const SAME_ANSWER = { ok: true, message: "If that email has an account, we've sent a link to reset the password." };

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const accounts = getAccountStore();
  if (!accounts) {
    return sendJson(res, 503, { error: "Password reset isn't available on this server yet." });
  }
  const mail = validateEmail(readBody(req).email);
  if (mail.error) return sendJson(res, 400, { error: mail.error });

  // Check that an email CAN go out before saving anything, and before looking up the account (so the answer
  // is the same for every address). On your own machine the link is printed in the terminal instead.
  const token = randomBytes(32).toString('base64url');
  const link = resetLink(token, process.env, req);
  if (!link || !(mailConfigured() || process.env.AUTH_ENV_FILE)) {
    console.error(`Password reset email not sent: set ${link ? 'MAIL_USER and MAIL_APP_PASSWORD' : 'APP_URL'}.`);
    return sendJson(res, 503, { error: "Password reset email isn't set up on this server yet. Please contact the admin." });
  }

  try {
    const account = await accounts.findByEmail(mail.email);
    if (account && !(await accounts.hasRecentReset(account.username, REPEAT_WAIT_MS))) {
      await accounts.createReset({
        username: account.username,
        tokenHash: hashToken(token),
        expiresAt: Date.now() + RESET_MINUTES * 60_000,
      });
      try {
        await sendPasswordResetEmail({ to: account.email, username: account.username, link });
      } catch (err) {
        // Nothing arrived: forget the request so trying again really sends, instead of being ignored.
        await accounts.removeReset(account.username).catch((e) => console.error(e.message));
        throw err;
      }
    }
  } catch (err) {
    console.error(err.message);
    return sendJson(res, 503, { error: "Couldn't process that right now. Please try again in a moment." });
  }
  return sendJson(res, 200, SAME_ANSWER);
}
