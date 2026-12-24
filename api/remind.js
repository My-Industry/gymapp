// POST /api/remind { id } -> { sent: true }
// Emails a member that their plan has expired or runs out within 7 days. Needs a signed-in session. The address and
// details come from the gym's own sheet, never from the request, and the username is the gym's name.
//
// The same function also serves POST /api/send-sms (see _lib/sms.js and vercel.json), so no new file is needed,
// and GET /api/remind?cron=1, the daily automatic SMS run.

import { readBody, sendJson } from './_lib/auth.js';
import { getSession } from './_lib/users.js';
import { SheetsError } from './_lib/sheets.js';
import { gymOf, storeFor } from './_lib/userStore.js';
import { hasFullAccess } from './_lib/staff.js';
import { mailConfigured, sendReminderEmail } from './_lib/mailer.js';
import { sendAutoSms, sendSms } from './_lib/sms.js';
import { todayInIndia } from '../src/lib/monthly.js';
import { memberStatus, normalizeEmail } from '../src/lib/members.js';

const REPEAT_WAIT_MS = 60_000; // one reminder per member per minute
const recent = new Map(); // "user|email" -> when it was sent (per server instance)

export default async function handler(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.searchParams.get('cron')) return sendAutoSms(req, res); // the scheduler has no session, only CRON_SECRET

  const session = await getSession(req);
  if (!session) return sendJson(res, 401, { error: 'Please sign in again.' });
  if (!hasFullAccess(session)) return sendJson(res, 403, { error: "Your role doesn't allow this." });
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  if (url.pathname === '/api/send-sms' || url.searchParams.get('sms')) return sendSms(req, res, session);

  const id = String(readBody(req).id || '').trim();
  if (!id) return sendJson(res, 400, { error: 'Missing member id.' });
  if (!mailConfigured()) {
    return sendJson(res, 503, { error: "Email isn't set up on this server yet. Please contact the admin." });
  }

  let key;
  try {
    const store = await storeFor(session);
    const member = (await store.list()).find((m) => m.id === id);
    if (!member) return sendJson(res, 404, { error: 'That member no longer exists.' });
    const email = normalizeEmail(member.email);
    if (!email) return sendJson(res, 400, { error: 'This member has no valid email address.' });
    if (member.inactive) return sendJson(res, 400, { error: 'This member is inactive (left the gym), so no reminder is sent.' });
    const status = memberStatus(member, todayInIndia());
    if (status.key === 'active') {
      return sendJson(res, 400, { error: "This member's plan doesn't expire within the next 7 days." });
    }

    const now = Date.now();
    for (const [k, at] of recent) if (now - at >= REPEAT_WAIT_MS) recent.delete(k);
    const wanted = `${gymOf(session)}|${email}`;
    if (recent.has(wanted)) {
      return sendJson(res, 429, { error: 'A reminder was just sent. Wait a minute before sending another.' });
    }
    key = wanted;
    recent.set(key, now);

    await sendReminderEmail({ username: gymOf(session), member: { ...member, email }, daysLeft: status.daysLeft });
    return sendJson(res, 200, { sent: true });
  } catch (err) {
    if (key) recent.delete(key); // nothing arrived, so trying again must really send
    console.error(err.message);
    if (err instanceof SheetsError) return sendJson(res, err.status, { error: err.message, code: err.code });
    return sendJson(res, 502, { error: "Couldn't send the email. Please try again in a moment." });
  }
}
