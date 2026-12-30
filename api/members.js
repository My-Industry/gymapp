// GET    /api/members          -> { members }
// POST   /api/members          body { members: [...] }  -> { members, skipped }
// PUT    /api/members          body { member }          -> { members }   (edit one member)
// DELETE /api/members          body { id }              -> { members }
// GET    /api/members?photo=ID -> { photo }             (base64 JPG, or '')
// PUT    /api/members          body { photo: { id, data } } -> { saved: true }
// Staff who are not managers can only GET, and get the short list (staffView): no dates, fees, phones or photos.
// Every call needs a signed-in session. Data lives in the person's own Google Sheet if they connected one in
// Profile, otherwise in the default sheet (see _lib/userStore.js and _lib/sheets.js).

import { readBody, sendJson } from './_lib/auth.js';
import { getSession } from './_lib/users.js';
import { SheetsError, cleanIncoming, cleanUpdate } from './_lib/sheets.js';
import { storeFor } from './_lib/userStore.js';
import { hasFullAccess, staffView } from './_lib/staff.js';
import { todayInIndia } from '../src/lib/monthly.js';
import { cleanPhoto } from '../src/lib/photo.js';

export default async function handler(req, res) {
  const session = await getSession(req);
  if (!session) return sendJson(res, 401, { error: 'Please sign in again.' });

  const full = hasFullAccess(session);
  const photoOf = new URL(req.url || '/', 'http://localhost').searchParams.get('photo');
  if (!full && (req.method !== 'GET' || photoOf)) {
    return sendJson(res, 403, { error: "Your role doesn't allow this." });
  }

  try {
    const store = await storeFor(session);

    if (req.method === 'GET' && photoOf) return sendJson(res, 200, { photo: await store.getPhoto(photoOf) });

    if (req.method === 'PUT' && readBody(req).photo) {
      const { id, data } = readBody(req).photo;
      const photo = cleanPhoto(data);
      if (!photo) return sendJson(res, 400, { error: "That picture couldn't be used. Try another one." });
      await store.setPhoto(String(id || '').trim(), photo);
      return sendJson(res, 200, { saved: true });
    }

    if (req.method === 'GET') {
      const members = await store.list();
      if (!full) return sendJson(res, 200, { members: staffView(members, session, todayInIndia()) });
      // First open of a new month (or after a long break): create the month tab(s). A failure here
      // must not stop the member list from loading.
      let warning;
      try {
        await store.ensureMonths(members);
      } catch (err) {
        console.error(`Monthly tab check failed: ${err.message}`);
        warning = `Couldn't create this month's record: ${err.message}`;
      }
      return sendJson(res, 200, { members, ...(warning && { warning }) });
    }

    if (req.method === 'POST') {
      const { members, error } = cleanIncoming(readBody(req).members);
      if (error) return sendJson(res, 400, { error });
      return sendJson(res, 200, await store.add(members));
    }

    if (req.method === 'PUT') {
      const { member, error } = cleanUpdate(readBody(req).member);
      if (error) return sendJson(res, 400, { error });
      return sendJson(res, 200, await store.update(member));
    }

    if (req.method === 'DELETE') {
      const id = String(readBody(req).id || '').trim();
      if (!id) return sendJson(res, 400, { error: 'Missing member id.' });
      return sendJson(res, 200, await store.remove(id));
    }

    res.setHeader('Allow', 'GET, POST, PUT, DELETE');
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
