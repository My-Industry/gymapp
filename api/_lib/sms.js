// POST /api/send-sms { id } -> { sent: true }
// Sends a test SMS to one member through httpSMS, which sends it from the owner's own Android phone.
// The number and the text both come from the gym's own sheet; neither is taken from the request.
//
//   GET  /api/connection?sms=1                          -> { templates: { expired, expiring } }
//   POST /api/connection?sms=1 { expired, expiring, autoBefore, autoAfter, afterDays } -> same   (admins only; Settings)
//   GET  /api/remind?cron=1        the daily automatic run (vercel.json "crons"); add &dry=1 to only list who would get one
// Served by api/remind.js (see vercel.json) because Vercel's free plan allows only 12 functions.
//
// Config (environment variables, server only):
//   HTTPSMS_API_KEY  the key from httpsms.com -> Settings
//   HTTPSMS_FROM     the phone's own number, as registered in the httpSMS Android app, e.g. +919876543210
//   SMS_AUTO_GYM     automatic SMS only: the username of the ONE gym it runs for (it is your phone and your bill)
//   CRON_SECRET      automatic SMS only: a long random string; Vercel sends it with the daily call

import { timingSafeEqual } from 'node:crypto';
import { readBody, sendJson } from './auth.js';
import { SheetsError } from './sheets.js';
import { gymOf, storeFor } from './userStore.js';
import { staffStoreFor } from './staff.js';
import { todayInIndia } from '../../src/lib/monthly.js';
import { gymNameFor, memberStatus, normalizePhone } from '../../src/lib/members.js';
import {
  AFTER_DAYS_DEFAULT, AFTER_DAYS_MAX, SMS_KINDS, SMS_MAX, autoKind, fillSms, unknownField,
} from '../../src/lib/smsTemplate.js';

const SEND_URL = 'https://api.httpsms.com/v1/messages/send';
const MAX_PER_RUN = 100; // automatic SMS in one day; Indian SIMs are usually capped around this
const BATCH = 5;
const REPEAT_WAIT_MS = 60_000; // one SMS per member per minute
const recent = new Map(); // "gym|phone" -> when it was sent (per server instance)

/** "+91XXXXXXXXXX", or null when it isn't a valid Indian mobile number. */
export function smsNumber(phone) {
  const digits = normalizePhone(phone);
  return digits ? `+${digits}` : null;
}

const phoneConfig = (env) => ({
  apiKey: String(env.HTTPSMS_API_KEY || '').trim(),
  from: String(env.HTTPSMS_FROM || '').trim(),
});

const deliver = ({ apiKey, from }, to, content) => fetch(SEND_URL, {
  method: 'POST',
  headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
  body: JSON.stringify({ from, to, content }),
  signal: AbortSignal.timeout(15_000),
});

/** Why the daily run would not send anything for this gym on this server, or ''. */
function autoBlocker(gym, env) {
  const missing = ['HTTPSMS_API_KEY', 'HTTPSMS_FROM', 'CRON_SECRET', 'SMS_AUTO_GYM'].filter((n) => !String(env[n] || '').trim());
  if (missing.length) return `Automatic sending isn't set up on this server. Missing: ${missing.join(', ')}.`;
  if (String(env.SMS_AUTO_GYM).trim().toLowerCase() !== gym) return "Automatic sending isn't turned on for your gym on this server.";
  return '';
}

/** Reads or saves the gym's two messages. The caller has already checked that this is an admin. */
export async function manageSmsTemplates(req, res, session) {
  const gym = gymOf(session);
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }
  const wanted = {};
  if (req.method === 'POST') {
    const body = readBody(req);
    for (const { key, label } of SMS_KINDS) {
      const text = String(body[key] ?? '').trim();
      if (text.length > SMS_MAX) return sendJson(res, 400, { error: `"${label}" is longer than ${SMS_MAX} characters.` });
      const bad = unknownField(text);
      if (bad) return sendJson(res, 400, { error: `"${label}": ${bad} isn't a field you can use.` });
      wanted[key] = text;
    }
    wanted.autoBefore = body.autoBefore === true;
    wanted.autoAfter = body.autoAfter === true;
    wanted.afterDays = Number(body.afterDays ?? AFTER_DAYS_DEFAULT);
    if (!Number.isInteger(wanted.afterDays) || wanted.afterDays < 1 || wanted.afterDays > AFTER_DAYS_MAX) {
      return sendJson(res, 400, { error: `Choose between 1 and ${AFTER_DAYS_MAX} days.` });
    }
    // Nobody should get the placeholder "Hii" automatically.
    if (wanted.autoBefore && !wanted.expiring) return sendJson(res, 400, { error: 'Write the "Plan expiring soon" message before sending it automatically.' });
    if (wanted.autoAfter && !wanted.expired) return sendJson(res, 400, { error: 'Write the "Plan expired" message before sending it automatically.' });
  }
  try {
    const store = await staffStoreFor(gym);
    if (req.method === 'POST') await store.setSmsTemplates(gym, wanted);
    return sendJson(res, 200, { templates: await store.getSmsTemplates(gym), autoBlocker: autoBlocker(gym, process.env) });
  } catch (err) {
    console.error(err.message);
    if (err.code === 'not-configured') return sendJson(res, err.status, { error: err.message });
    return sendJson(res, 503, { error: "Couldn't reach your Google Sheet. Please try again in a moment." });
  }
}

export async function sendSms(req, res, session, env = process.env) {
  const id = String(readBody(req).id || '').trim();
  if (!id) return sendJson(res, 400, { error: 'Missing member id.' });

  const phone = phoneConfig(env);
  const missing = [!phone.apiKey && 'HTTPSMS_API_KEY', !phone.from && 'HTTPSMS_FROM'].filter(Boolean);
  if (missing.length) {
    return sendJson(res, 503, { error: `SMS isn't set up on this server. Missing: ${missing.join(', ')}.` });
  }

  let key;
  try {
    const store = await storeFor(session);
    const member = (await store.list()).find((m) => m.id === id);
    if (!member) return sendJson(res, 404, { error: 'That member no longer exists.' });
    const to = smsNumber(member.phone);
    if (!to) return sendJson(res, 400, { error: 'This member has no valid mobile number.' });
    if (member.inactive) return sendJson(res, 400, { error: 'This member is inactive (left the gym), so no SMS is sent.' });

    const now = Date.now();
    for (const [k, at] of recent) if (now - at >= REPEAT_WAIT_MS) recent.delete(k);
    const wanted = `${gymOf(session)}|${to}`;
    if (recent.has(wanted)) {
      return sendJson(res, 429, { error: 'An SMS was just sent. Wait a minute before sending another.' });
    }
    key = wanted;
    recent.set(key, now);

    const templates = await (await staffStoreFor(gymOf(session))).getSmsTemplates(gymOf(session));
    const kind = memberStatus(member, todayInIndia()).key === 'expired' ? 'expired' : 'expiring';
    const content = fillSms(templates[kind], { member, gym: gymNameFor(gymOf(session)) });

    const reply = await deliver(phone, to, content);
    if (!reply.ok) {
      recent.delete(key); // nothing was accepted, so trying again must really send
      const detail = (await reply.json().catch(() => ({})))?.message;
      console.error(`httpSMS replied ${reply.status}`);
      const error = reply.status === 401
        ? 'httpSMS rejected the API key. Check HTTPSMS_API_KEY.'
        : `httpSMS couldn't send the SMS (${reply.status})${detail ? `: ${detail}` : ''}.`;
      return sendJson(res, 502, { error });
    }
    return sendJson(res, 200, { sent: true });
  } catch (err) {
    if (key) recent.delete(key);
    console.error(err.message);
    if (err instanceof SheetsError) return sendJson(res, err.status, { error: err.message, code: err.code });
    return sendJson(res, 502, { error: "Couldn't reach httpSMS. Please try again in a moment." });
  }
}

function fromScheduler(req, env) {
  const secret = String(env.CRON_SECRET || '').trim();
  const given = Buffer.from(String(req.headers?.authorization || ''));
  const wanted = Buffer.from(`Bearer ${secret}`);
  return Boolean(secret) && given.length === wanted.length && timingSafeEqual(given, wanted);
}

/** The daily run: "day before expiry" and "daily after expiry" messages for the gym named in SMS_AUTO_GYM. */
export async function sendAutoSms(req, res, env = process.env) {
  if (!fromScheduler(req, env)) return sendJson(res, 401, { error: 'Not allowed.' });
  const gym = String(env.SMS_AUTO_GYM || '').trim().toLowerCase();
  const blocker = autoBlocker(gym, env);
  if (blocker) return sendJson(res, 503, { error: blocker });
  const dry = new URL(req.url || '/', 'http://localhost').searchParams.get('dry') === '1';

  try {
    const store = await staffStoreFor(gym);
    const settings = await store.getSmsTemplates(gym);
    if (!settings.autoBefore && !settings.autoAfter) return sendJson(res, 200, { sent: 0, note: 'Automatic SMS is off in Settings.' });

    const today = todayInIndia();
    const done = await store.smsSentOn(gym, today);
    const due = [];
    for (const member of await (await storeFor({ user: gym })).list()) {
      if (member.inactive || done.has(member.id)) continue;
      const kind = autoKind(memberStatus(member, today).daysLeft, settings);
      const to = smsNumber(member.phone);
      if (kind && to && settings[kind]) due.push({ member, kind, to });
    }
    const todo = due.slice(0, Math.max(0, MAX_PER_RUN - done.size));
    if (dry) return sendJson(res, 200, { dry: true, due: todo.map(({ member, kind }) => ({ id: member.id, name: member.name, kind })) });

    const phone = phoneConfig(env);
    let sent = 0;
    let failed = 0;
    for (let i = 0; i < todo.length; i += BATCH) {
      const results = await Promise.all(todo.slice(i, i + BATCH).map(async ({ member, kind, to }) => {
        try {
          const reply = await deliver(phone, to, fillSms(settings[kind], { member, gym: gymNameFor(gym) }));
          if (reply.ok) return member.id;
          console.error(`httpSMS replied ${reply.status} for ${member.id}`);
        } catch (err) {
          console.error(`${member.id}: ${err.message}`);
        }
        return null;
      }));
      const ok = results.filter(Boolean);
      if (ok.length) await store.logSms(gym, today, ok); // written as we go, so a repeated run skips them
      sent += ok.length;
      failed += results.length - ok.length;
      if (!ok.length) break; // everything refused (wrong key, limit reached): stop trying
    }
    return sendJson(res, 200, { sent, failed, notTried: due.length - sent - failed });
  } catch (err) {
    console.error(err.message);
    return sendJson(res, 503, { error: 'The automatic SMS run failed.' });
  }
}
