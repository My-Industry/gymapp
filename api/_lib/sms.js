// POST /api/send-sms { id } -> { sent: true }
// Sends a test SMS to one member through httpSMS, which sends it from the owner's own Android phone.
// The number and the values come from the gym's own sheet and the wording is fixed; a send takes neither from the request.
//
//   GET  /api/connection?sms=1                          -> { settings, autoBlocker, sent: { auto, manual, total } }
//   POST /api/connection?sms=1 { ...settings, see smsTemplate.js }                       -> same   (admins only; Settings)
//   GET  /api/remind?cron=1        the daily automatic run (vercel.json "crons"); add &dry=1 to only list who would get one
// Served by api/remind.js (see vercel.json) because Vercel's free plan allows only 12 functions.
//
// Config (environment variables, server only):
//   HTTPSMS_API_KEY  the key from httpsms.com -> Settings
//   HTTPSMS_FROM     the phone's own number, as registered in the httpSMS Android app, e.g. +919876543210
//   CRON_SECRET      automatic SMS only: a long random string; Vercel sends it with the daily call
//
// Automatic SMS runs only for the gyms the super admin turned on (/superadmin -> the gym). Every text goes out
// from the one phone above, so it is the application owner's limit and bill.

import { timingSafeEqual } from 'node:crypto';
import { readBody, sendJson } from './auth.js';
import { SheetsError } from './sheets.js';
import { gymOf, ownConnection, storeFor } from './userStore.js';
import { staffStoreFor } from './staff.js';
import { getAccountStore } from './accounts.js';
import { todayInIndia } from '../../src/lib/monthly.js';
import { gymNameFor, memberStatus, normalizePhone } from '../../src/lib/members.js';
import { autoKind, cleanSmsSettings, fillSms } from '../../src/lib/smsTemplate.js';

const SEND_URL = 'https://api.httpsms.com/v1/messages/send';
const MAX_PER_RUN = 100; // automatic SMS in one day for one gym; Indian SIMs are usually capped around this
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

/** What the server itself lacks for automatic sending, or ''. */
function serverBlocker(env) {
  const missing = ['HTTPSMS_API_KEY', 'HTTPSMS_FROM', 'CRON_SECRET'].filter((n) => !String(env[n] || '').trim());
  if (!getAccountStore(env)) missing.push('GOOGLE_SHEET_ID_server');
  return missing.length ? `Automatic sending isn't set up on this server. Missing: ${missing.join(', ')}.` : '';
}

/** Why the daily run would not send anything for this gym, or ''. */
async function autoBlocker(gym, env) {
  const blocker = serverBlocker(env);
  if (blocker) return blocker;
  if ((await getAccountStore(env).listAutoSmsGyms()).includes(gym)) return '';
  return "Automatic sending isn't turned on for your gym. Ask the app's admin to turn it on.";
}

/** Reads or saves the gym's SMS settings. The caller has already checked that this is an admin. */
export async function manageSmsSettings(req, res, session) {
  const gym = gymOf(session);
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }
  const wanted = req.method === 'POST' ? cleanSmsSettings(readBody(req)) : {};
  if (wanted.error) return sendJson(res, 400, { error: wanted.error });
  try {
    const store = await staffStoreFor(gym);
    if (req.method === 'POST') await store.setSmsSettings(gym, wanted.settings);
    const settings = await store.getSmsSettings(gym);
    const { auto, manual, total } = await store.countSms(gym, todayInIndia().slice(0, 7));
    return sendJson(res, 200, { settings, autoBlocker: await autoBlocker(gym, process.env), sent: { auto, manual, total } });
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

    const gymStore = await staffStoreFor(gymOf(session));
    const settings = await gymStore.getSmsSettings(gymOf(session));
    const { key: state, daysLeft } = memberStatus(member, todayInIndia());
    const content = fillSms(state === 'expired' ? 'expired' : 'expiring', settings, { member, gym: gymNameFor(gymOf(session)), daysLeft });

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
    // The SMS has gone, so a problem writing it down must not be reported as a failed send.
    try {
      const today = todayInIndia();
      await gymStore.smsSentOn(gymOf(session), today); // makes the log tab on first use
      await gymStore.logSms(gymOf(session), today, [member.id]);
    } catch (err) {
      console.error(`SMS sent but not logged: ${err.message}`);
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

/** The members of `gym` who are due today and not yet texted. `handled` is shared by gyms on the same sheet. */
async function dueFor(gym, settings, today, handled, room) {
  const due = [];
  for (const member of await (await storeFor({ user: gym })).list()) {
    if (member.inactive || handled.has(member.id)) continue;
    const { daysLeft } = memberStatus(member, today);
    const kind = autoKind(daysLeft, settings);
    const to = smsNumber(member.phone);
    if (kind && to) due.push({ member, kind, to, daysLeft });
  }
  const todo = due.slice(0, room);
  for (const { member } of todo) handled.add(member.id);
  return { todo, waiting: due.length - todo.length };
}

/** Sends one gym's messages, a few at a time. Returns { sent, failed }. */
async function sendBatches(gym, store, settings, today, todo, phone) {
  let sent = 0;
  let failed = 0;
  for (let i = 0; i < todo.length; i += BATCH) {
    const results = await Promise.all(todo.slice(i, i + BATCH).map(async ({ member, kind, to, daysLeft }) => {
      try {
        const reply = await deliver(phone, to, fillSms(kind, settings, { member, gym: gymNameFor(gym), daysLeft }));
        if (reply.ok) return member.id;
        console.error(`httpSMS replied ${reply.status} for ${member.id}`);
      } catch (err) {
        console.error(`${member.id}: ${err.message}`);
      }
      return null;
    }));
    const ok = results.filter(Boolean);
    if (ok.length) await store.logSms(gym, today, ok, 'Auto'); // written as we go, so a repeated run skips them
    sent += ok.length;
    failed += results.length - ok.length;
    if (!ok.length) break; // everything refused (wrong key, limit reached): stop trying
  }
  return { sent, failed };
}

/** The daily run: the "before expiry" and "after expiry" messages of every gym the super admin turned on. */
export async function sendAutoSms(req, res, env = process.env) {
  if (!fromScheduler(req, env)) return sendJson(res, 401, { error: 'Not allowed.' });
  const blocker = serverBlocker(env);
  if (blocker) return sendJson(res, 503, { error: blocker });
  const dry = new URL(req.url || '/', 'http://localhost').searchParams.get('dry') === '1';

  try {
    const today = todayInIndia();
    const errors = [];
    const gyms = [];
    // Gyms without their own sheet share one member list, so a member texted for one of them is skipped by the others.
    const sheets = new Map(); // sheet -> ids already texted today
    for (const gym of await getAccountStore(env).listAutoSmsGyms()) {
      try {
        const store = await staffStoreFor(gym);
        const sheet = (await ownConnection(gym, env))?.fingerprint || 'default';
        const done = await store.smsSentOn(gym, today);
        if (!sheets.has(sheet)) sheets.set(sheet, new Set());
        for (const id of done) sheets.get(sheet).add(id);
        gyms.push({ gym, store, handled: sheets.get(sheet), sentToday: done.size });
      } catch (err) {
        console.error(`${gym}: ${err.message}`);
        errors.push(gym);
      }
    }

    const phone = phoneConfig(env);
    const due = [];
    let on = 0;
    let sent = 0;
    let failed = 0;
    let notTried = 0;
    // One gym at a time, and one broken sheet must not stop the others.
    for (const { gym, store, handled, sentToday } of gyms) {
      try {
        const settings = await store.getSmsSettings(gym);
        if (!settings.autoBefore && !settings.autoAfter) continue;
        on += 1;
        const { todo, waiting } = await dueFor(gym, settings, today, handled, Math.max(0, MAX_PER_RUN - sentToday));
        if (dry) {
          due.push(...todo.map(({ member, kind }) => ({ gym, id: member.id, name: member.name, kind })));
          continue;
        }
        const result = await sendBatches(gym, store, settings, today, todo, phone);
        sent += result.sent;
        failed += result.failed;
        notTried += waiting + todo.length - result.sent - result.failed;
      } catch (err) {
        console.error(`${gym}: ${err.message}`);
        errors.push(gym);
      }
    }

    const failedGyms = errors.length ? { errors } : {};
    if (!on && !errors.length) return sendJson(res, 200, { sent: 0, note: 'Automatic SMS is off for every gym.' });
    if (dry) return sendJson(res, 200, { dry: true, due, ...failedGyms });
    return sendJson(res, 200, { sent, failed, notTried, ...failedGyms });
  } catch (err) {
    console.error(err.message);
    return sendJson(res, 503, { error: 'The automatic SMS run failed.' });
  }
}
