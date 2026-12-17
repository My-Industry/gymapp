// Picks the Google Sheet that holds THIS person's members: the sheet they connected in Profile
// (their own service account + sheet link, saved in the Accounts tab), or, when they haven't
// connected one, the default sheet from the server's environment variables.
//
// Files/folders starting with "_" inside /api are NOT exposed as endpoints by Vercel.

import { getAccountStore } from './accounts.js';
import { decryptSecret, boxSecret } from './secretBox.js';
import { SheetsError, createSheetStore, getStore, parseSheetId } from './sheets.js';

const MAX_STORES = 50;
const stores = new Map(); // fingerprint -> store, so a gym's Google token is reused between requests

/** The gym a session belongs to: a staff member works in their manager's gym. */
export const gymOf = (session) => session?.gym || session?.user;

/**
 * The Google connection of a gym: { config, fingerprint } for the sheet it connected in Profile, or null when it
 * uses the server's default sheet.
 */
export async function ownConnection(gym, env = process.env) {
  const accounts = getAccountStore(env);
  const account = accounts && gym ? await accounts.findByUsername(gym) : null;
  if (!(account?.keyEnc && account.serviceEmail && account.sheetLink)) return null;
  const key = decryptSecret(account.keyEnc, boxSecret(env));
  const sheetId = parseSheetId(account.sheetLink);
  if (!key || !sheetId) {
    throw new SheetsError('failed',
      "Your saved Google connection can't be read. Open Profile and connect your sheet again.", 502);
  }
  return {
    config: { ok: true, email: account.serviceEmail, key, sheetId },
    fingerprint: `${account.username}|${account.serviceEmail}|${sheetId}|${account.keyEnc.slice(-16)}`,
  };
}

export async function storeFor(session, env = process.env) {
  const own = await ownConnection(gymOf(session), env);
  if (!own) return getStore(env);
  if (!stores.has(own.fingerprint)) {
    if (stores.size >= MAX_STORES) stores.clear();
    stores.set(own.fingerprint, createSheetStore(own.config));
  }
  return stores.get(own.fingerprint);
}
