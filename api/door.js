// The gym door: the face/fingerprint machine (talks to us) and the pages that show its entries.
// One file on purpose: Vercel's free plan allows only 12 serverless functions in total.
//
// FROM THE MACHINE (no sign-in; the machine is recognised by its serial number, see vercel.json rewrites):
//   GET  /iclock/cdata?SN=..                  hello  -> its settings
//   POST /iclock/cdata?SN=..&table=ATTLOG     entries -> "OK: <lines>"
//   GET  /iclock/getrequest?SN=..             "anything for me?" -> OK
//   POST /iclock/devicecmd?SN=..              result of a command -> OK
// FROM THE APPS (signed in):
//   GET    /api/door?view=attendance&date=YYYY-MM-DD   -> { date, entries: [...], people: [...] }
//   GET    /api/door?view=devices                       -> { devices: [{ serial, name, registeredAt, lastSeen }] }
//   POST   /api/door  body { serial, name }             -> register a machine (admin)
//   DELETE /api/door?serial=..                          -> unregister a machine (admin)

import { sendJson } from './_lib/auth.js';
import { getAccountStore } from './_lib/accounts.js';
import { handshakeText, parseAttlog } from './_lib/adms.js';
import { SheetsError } from './_lib/sheets.js';
import { getSession } from './_lib/users.js';
import { gymOf, storeFor } from './_lib/userStore.js';
import { hasFullAccess } from './_lib/staff.js';
import { normalizeSerial, peopleOn } from '../src/lib/checkins.js';
import { isValidISODate } from '../src/lib/members.js';
import { todayInIndia } from '../src/lib/monthly.js';

// The machine's upload is tab-separated plain text: it must reach us untouched.
export const config = { api: { bodyParser: false } };

/** The gym's sheet for a person. Replaceable in tests. */
export const hooks = { storeFor };

const MAX_BODY = 1_000_000; // bytes; one upload never needs more
const MAX_DEVICES_PER_GYM = 5;

async function readText(req) {
  if (typeof req.rawBody === 'string') return req.rawBody;
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');
  if (typeof req.body === 'string') return req.body;
  if (req.body && typeof req.body === 'object') return JSON.stringify(req.body); // already parsed JSON (tests, other hosts)
  if (typeof req.on !== 'function') return '';
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) break;
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

const text = (res, status, body) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'text/plain');
  res.status(status);
  return res.send ? res.send(body) : res.end(body);
};

const queryOf = (req) => new URL(req.url || '/', 'http://localhost').searchParams;

// ---- the machine ------------------------------------------------------------

async function fromMachine(req, res, name) {
  const query = queryOf(req);
  const serial = normalizeSerial(query.get('SN'));
  if (!serial) return text(res, 400, 'ERROR: no serial number');

  const accounts = getAccountStore();
  if (!accounts) return text(res, 503, 'ERROR: server not set up');

  try {
    const device = await accounts.findDevice(serial);
    if (!device) return text(res, 403, 'ERROR: this machine is not registered');
    await accounts.touchDevice(device).catch((err) => console.error(`Machine last-seen not saved: ${err.message}`)); // at most every 5 minutes

    if (name === 'cdata' && req.method === 'GET') return text(res, 200, handshakeText(serial));

    if (name === 'cdata' && req.method === 'POST') {
      if (query.get('table') !== 'ATTLOG') { await readText(req); return text(res, 200, 'OK'); }
      const { entries, total } = parseAttlog(await readText(req), { today: todayInIndia() });
      if (entries.length) {
        const store = await hooks.storeFor({ user: device.username });
        await store.addAttendance(entries, { machine: device.name || serial });
      }
      return text(res, 200, `OK: ${total}`);
    }

    if (name === 'getrequest' || name === 'devicecmd') {
      if (req.method === 'POST') await readText(req);
      return text(res, 200, 'OK');
    }
    return text(res, 200, 'OK'); // other calls the machine may make (ping, realtime data): nothing to do
  } catch (err) {
    // Not "OK": the machine keeps its entries and sends them again later.
    console.error(`Machine ${serial}: ${err.message}`);
    return text(res, 500, 'ERROR: try again later');
  }
}

// ---- the apps ---------------------------------------------------------------

const deviceView = (d) => ({ serial: d.serial, name: d.name, registeredAt: d.registeredAt, lastSeen: d.lastSeen });

async function fromApp(req, res) {
  const session = await getSession(req);
  if (!session) return sendJson(res, 401, { error: 'Please sign in again.' });
  if (!hasFullAccess(session)) return sendJson(res, 403, { error: "Your role doesn't allow this." });
  const query = queryOf(req);

  try {
    if (req.method === 'GET' && query.get('view') === 'attendance') {
      const date = query.get('date') || todayInIndia();
      if (!isValidISODate(date)) return sendJson(res, 400, { error: 'That date is not valid.' });
      const entries = await (await hooks.storeFor(session)).attendanceOn(date);
      return sendJson(res, 200, { date, entries, people: peopleOn(entries) });
    }

    const accounts = getAccountStore();
    if (!accounts) return sendJson(res, 503, { error: 'The accounts sheet is not set up on the server yet (GOOGLE_SHEET_ID_server).' });
    const mine = async () => (await accounts.listDevices()).filter((d) => d.username === gymOf(session));

    if (req.method === 'GET' && query.get('view') === 'devices') {
      return sendJson(res, 200, { devices: (await mine()).map(deviceView) });
    }

    if (req.method === 'POST' || req.method === 'DELETE') {
      if (session.role !== 'admin') return sendJson(res, 403, { error: 'Only an admin can add or remove a machine.' });
    }

    if (req.method === 'POST') {
      let body = {};
      try { body = JSON.parse((await readText(req)) || '{}'); } catch { /* answered below */ }
      const serial = normalizeSerial(body.serial);
      const name = String(body.name ?? '').trim().slice(0, 40);
      if (!serial) return sendJson(res, 400, { error: 'Type the serial number printed on the machine (letters and digits only).' });
      if ((await mine()).length >= MAX_DEVICES_PER_GYM) return sendJson(res, 400, { error: `You can register up to ${MAX_DEVICES_PER_GYM} machines.` });
      await accounts.addDevice({ serial, username: session.user, name: name || 'Front door' });
      return sendJson(res, 200, { devices: (await mine()).map(deviceView) });
    }

    if (req.method === 'DELETE') {
      const serial = normalizeSerial(query.get('serial'));
      if (!serial || !(await accounts.removeDevice(serial, session.user))) {
        return sendJson(res, 404, { error: 'That machine is not registered here.' });
      }
      return sendJson(res, 200, { devices: (await mine()).map(deviceView) });
    }

    res.setHeader('Allow', 'GET, POST, DELETE');
    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    if (err instanceof SheetsError) {
      if (err.code !== 'not-configured') console.error(err.message);
      return sendJson(res, err.status, { error: err.message, code: err.code });
    }
    console.error(err);
    return sendJson(res, 500, { error: 'Server error' });
  }
}

export default async function handler(req, res) {
  const machine = queryOf(req).get('machine');
  return machine ? fromMachine(req, res, machine) : fromApp(req, res);
}
