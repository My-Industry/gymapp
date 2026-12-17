// The gym's staff and the notices for them, served from /api/connection (Vercel's free plan allows only 12 functions).
//   GET    ?staff=1                  -> { gym, staff: [{ username, name, phone, email, role, roleLabel, status, login, createdAt }] }
//   POST   ?staff=1 { name, phone, email, role }     -> same list. No password: an email with a one-time link goes out.
//   PUT    ?staff=1 { username, role? , resend? }    -> same list. Changes the role, and/or sends a fresh link.
//   DELETE ?staff=1&username=ravi.kumar              -> same list
//   GET    ?notices=1                -> { notices: [{ id, title, message, by, createdAt }] }  (everyone signed in)
//   POST   ?notices=1 { title, message }             -> same list   (owner / Manager)
//   DELETE ?notices=1&id=<createdAt>                 -> same list   (owner / Manager)
// Both live in the gym's own sheet (Staff and Notices tabs). Owner and Manager only, except reading notices.
//
// Files/folders starting with "_" inside /api are NOT exposed as endpoints by Vercel.

import { randomBytes } from 'node:crypto';
import { readBody, sendJson } from './auth.js';
import { appBaseUrl, hashToken } from './resetToken.js';
import { mailConfigured, sendStaffInviteEmail } from './mailer.js';
import { validateEmail } from './signup.js';
import { STAFF_ROLES, hasFullAccess, roleLabel, staffStoreFor, uniqueUsername } from './staff.js';
import { gymOf } from './userStore.js';
import { formatPhone, normalizePhone } from '../../src/lib/members.js';

export const INVITE_HOURS = 72;
const MAX_STAFF = 30;
const MAX_NOTICES = 200;

const FORBIDDEN = "Your role doesn't allow this.";

const staffView = (gym) => (x) => ({
  username: x.username, name: x.name, phone: x.phone, email: x.email, role: x.role, roleLabel: roleLabel(x.role),
  status: x.hash ? 'active' : 'invited', createdAt: x.createdAt, login: `${x.username}@${gym}`,
});

const FRIENDLY = new Set(['conflict', 'not-found-account', 'not-configured']);
function failure(res, err) {
  console.error(err.message);
  if (FRIENDLY.has(err.code)) return sendJson(res, err.status, { error: err.message });
  return sendJson(res, 503, { error: "Couldn't reach your Google Sheet. Check that it is still shared with your service account, then try again." });
}

/** Makes a fresh one-time link for this person and emails it. Throws an Error with a safe message when it can't. */
async function sendInvite({ store, gym, person, req }) {
  const base = appBaseUrl(process.env, req);
  if (!base) throw new Error('The site address is not set on the server (APP_URL), so the link cannot be made.');
  const token = randomBytes(32).toString('base64url');
  await store.setStaffInvite(gym, person.username, hashToken(token), Date.now() + INVITE_HOURS * 3600 * 1000);
  const link = `${base}/?invite=${token}&gym=${encodeURIComponent(gym)}`;
  try {
    const sent = await sendStaffInviteEmail({
      to: person.email, name: person.name, role: roleLabel(person.role), gym, username: person.username, link, hours: INVITE_HOURS,
    });
    if (!sent.sent) throw new Error("Email isn't set up on this server yet (MAIL_USER and MAIL_APP_PASSWORD).");
  } catch (err) {
    await store.setStaffInvite(gym, person.username, '', 0).catch(() => {}); // nothing is left lying around unsent
    throw new Error(err.message.startsWith('Email') ? err.message : `The email could not be sent: ${err.message}`);
  }
}

export async function manageStaff(req, res, session) {
  if (!hasFullAccess(session)) return sendJson(res, 403, { error: FORBIDDEN });
  const gym = gymOf(session);
  const query = new URL(req.url || '/', 'http://localhost').searchParams;
  try {
    const store = await staffStoreFor(gym);
    const list = async (status = 200) => sendJson(res, status, { gym, staff: (await store.listStaff(gym)).map(staffView(gym)) });

    if (req.method === 'GET') return await list();

    if (req.method === 'POST') {
      const body = readBody(req);
      const name = String(body.name ?? '').trim().slice(0, 60);
      if (!name) return sendJson(res, 400, { error: 'Enter their name.' });
      const phone = normalizePhone(body.phone);
      if (!phone) return sendJson(res, 400, { error: 'Enter a valid 10-digit mobile number.' });
      const mail = validateEmail(body.email);
      if (mail.error) return sendJson(res, 400, { error: mail.error });
      const role = String(body.role ?? '');
      if (!Object.hasOwn(STAFF_ROLES, role)) return sendJson(res, 400, { error: 'Choose a role: Trainer, Manager or House Keeping.' });
      if (!mailConfigured()) return sendJson(res, 503, { error: "Email isn't set up on this server yet, so the invitation can't be sent." });

      const existing = await store.listStaff(gym);
      if (existing.length >= MAX_STAFF) return sendJson(res, 400, { error: `You can add up to ${MAX_STAFF} staff.` });
      const username = uniqueUsername(name, new Set(existing.map((x) => x.username)));
      await store.addStaff({ gym, username, name, phone: formatPhone(phone), email: mail.email, role });
      try {
        await sendInvite({ store, gym, person: { username, name, email: mail.email, role }, req });
      } catch (err) {
        await store.removeStaff(gym, username).catch(() => {}); // not invited, so not added
        return sendJson(res, 502, { error: err.message });
      }
      return await list(201);
    }

    if (req.method === 'PUT') {
      const body = readBody(req);
      const person = (await store.listStaff(gym)).find((x) => x.username === String(body.username ?? '').trim().toLowerCase());
      if (!person) return sendJson(res, 404, { error: 'That staff member was not found.' });
      const mine = `${person.username}@${gym}` === session.user;
      if (body.role !== undefined) {
        if (!Object.hasOwn(STAFF_ROLES, body.role)) return sendJson(res, 400, { error: 'Choose a role: Trainer, Manager or House Keeping.' });
        if (mine && body.role !== person.role) return sendJson(res, 400, { error: "You can't change your own role." });
        if (body.role !== person.role) await store.setStaffRole(gym, person.username, body.role);
      }
      if (body.resend) {
        if (!mailConfigured()) return sendJson(res, 503, { error: "Email isn't set up on this server yet, so the link can't be sent." });
        try {
          await sendInvite({ store, gym, person: { ...person, role: body.role ?? person.role }, req });
        } catch (err) {
          return sendJson(res, 502, { error: err.message });
        }
      }
      return await list();
    }

    if (req.method === 'DELETE') {
      const username = String(query.get('username') ?? '').trim().toLowerCase();
      if (`${username}@${gym}` === session.user) return sendJson(res, 400, { error: "You can't remove your own login." });
      if (!username || !(await store.removeStaff(gym, username))) {
        return sendJson(res, 404, { error: 'That staff member was not found.' });
      }
      return await list();
    }

    res.setHeader('Allow', 'GET, POST, PUT, DELETE');
    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    return failure(res, err);
  }
}

const noticeView = (n) => ({ id: n.createdAt, title: n.title, message: n.message, by: n.by, createdAt: n.createdAt });

export async function manageNotices(req, res, session) {
  const gym = gymOf(session);
  const query = new URL(req.url || '/', 'http://localhost').searchParams;
  try {
    const store = await staffStoreFor(gym);
    const list = async (status = 200) => sendJson(res, status, { notices: (await store.listNotices(gym)).map(noticeView) });

    if (req.method === 'GET') return await list();
    if (!hasFullAccess(session)) return sendJson(res, 403, { error: FORBIDDEN });

    if (req.method === 'POST') {
      const body = readBody(req);
      const title = String(body.title ?? '').trim().slice(0, 80);
      const message = String(body.message ?? '').trim().slice(0, 1000);
      if (!title) return sendJson(res, 400, { error: 'Give the notice a title.' });
      if ((await store.listNotices(gym)).length >= MAX_NOTICES) return sendJson(res, 400, { error: 'Delete some old notices first.' });
      await store.addNotice({ gym, title, message, by: session.name || session.user });
      return await list(201);
    }

    if (req.method === 'DELETE') {
      if (!(await store.removeNotice(gym, query.get('id')))) return sendJson(res, 404, { error: 'That notice was not found.' });
      return await list();
    }

    res.setHeader('Allow', 'GET, POST, DELETE');
    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    return failure(res, err);
  }
}
