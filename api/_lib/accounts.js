// Accounts live in a separate "server" Google Sheet (GOOGLE_SHEET_ID_server), apart from
// any gym's member data. Same service account as the members sheet, so share that sheet
// with the service account's email too (Editor).
//
//   Accounts tab         Username | Password Hash | Email | Role | Created At |
//                        Service Account Email | Private Key (encrypted) | Sheet Link
//   Password Resets tab  Username | Token Hash | Expires At | Created At | Used
//   Devices tab          Serial | Username | Name | Registered At | Last Seen   (door machines, see adms.js)
//   Super Admins tab     Username | Email | Password Hash | Created At | Invite Token Hash | Invite Expires At
//                        (the application owner's console; see superadmin.js and scripts/create-superadmin.mjs)
//   Auto SMS tab         Gym | Turned On At      (the gyms the super admin allows to send automatic SMS)
//   Staff tab            Username | Password Hash | Name | Created At | Gym | Phone | Email | Role | Invite Token Hash | Invite Expires At
//   Notices tab          Gym | Created At | Title | Message | By
//   SMS Templates tab    Gym | Expired Message | Expiring Message | Updated At | Auto Before | Auto After | After Days |
//                        Before Days | Every (days) | Gym Name | App Line   (the two Message columns are no longer used)
//   SMS Log tab          Gym | Date | Member ID | Type   (every SMS sent: counted for the gym and super admin, and the daily run skips today's)
//                        (a gym's own staff logins, notices and SMS texts. NOT in this server sheet: they live in the gym's own
//                        sheet, see staff.js)
//
// The last three Accounts columns are a gym's own Google connection (see api/connection.js).
// Only password HASHES are stored, reset tokens are stored as hashes too, and the private key is
// encrypted (see secretBox.js), so reading the sheet never reveals a password, reset link or key.
//
// Files/folders starting with "_" inside /api are NOT exposed as endpoints by Vercel.

import { createGoogleClient, readAccountsConfig, SheetsError } from './sheets.js';
import { DEFAULT_SMS_SETTINGS } from '../../src/lib/smsTemplate.js';

export const ACCOUNT_HEADERS = [
  'Username', 'Password Hash', 'Email', 'Role', 'Created At',
  'Service Account Email', 'Private Key (encrypted)', 'Sheet Link',
];
export const RESET_HEADERS = ['Username', 'Token Hash', 'Expires At', 'Created At', 'Used'];
export const SUPER_HEADERS = ['Username', 'Email', 'Password Hash', 'Created At', 'Invite Token Hash', 'Invite Expires At'];
export const DEVICE_HEADERS = ['Serial', 'Username', 'Name', 'Registered At', 'Last Seen'];
export const STAFF_HEADERS = [
  'Username', 'Password Hash', 'Name', 'Created At', 'Gym', 'Phone', 'Email', 'Role', 'Invite Token Hash', 'Invite Expires At',
];
export const NOTICE_HEADERS = ['Gym', 'Created At', 'Title', 'Message', 'By'];
export const SMS_HEADERS = [
  'Gym', 'Expired Message', 'Expiring Message', 'Updated At', 'Auto Before', 'Auto After', 'After Days',
  'Before Days', 'Every (days)', 'Gym Name', 'App Line',
];
export const SMS_LOG_HEADERS = ['Gym', 'Date', 'Member ID', 'Type']; // Type: 'Auto' or 'Manual' (blank in older rows)
export const AUTO_SMS_HEADERS = ['Gym', 'Turned On At'];
const AUTO_SMS_TAB = 'Auto SMS';
const SMS_TAB = 'SMS Templates';
const SMS_LOG_TAB = 'SMS Log';
const NOTICES_TAB = 'Notices';
const STAFF_TAB = 'Staff';
const DEVICES_TAB = 'Devices';
const ACCOUNTS_TAB = 'Accounts';
const SUPER_TAB = 'Super Admins';
const RESETS_TAB = 'Password Resets';
const lastColumn = (headers) => String.fromCharCode(64 + headers.length); // 5 -> "E", 8 -> "H"

const CACHE_MS = 30_000; // how long the account list is reused between requests
const REFRESH_MS = 5_000; // a miss refreshes the list, but not more often than this

const clean = (v) => String(v ?? '').trim();

export function createAccountStore(config, fetchImpl = fetch, { now = () => Date.now() } = {}) {
  const { call } = createGoogleClient(config, fetchImpl);
  const checked = new Set(); // tabs this server instance already made sure exist
  let cache = null; // { accounts, at }

  const rangeOf = (tab, cells) => `'${tab}'!${cells}`;
  const valuesUrl = (tab, cells, suffix = '') => `/values/${encodeURIComponent(rangeOf(tab, cells))}${suffix}`;

  const writeRow = (tab, headers, rowNumber, values) =>
    call(`${valuesUrl(tab, `A${rowNumber}:${lastColumn(headers)}${rowNumber}`)}?valueInputOption=RAW`, {
      method: 'PUT',
      body: JSON.stringify({ values: [values] }),
    });

  /** Creates the tab (with its header row) on first use. */
  async function ensureTab(tab, headers) {
    if (checked.has(tab)) return;
    const meta = await call('?fields=sheets.properties(sheetId,title)');
    if (!(meta.sheets || []).some((s) => s.properties?.title === tab)) {
      try {
        await call(':batchUpdate', {
          method: 'POST',
          body: JSON.stringify({ requests: [{ addSheet: { properties: { title: tab } } }] }),
        });
      } catch (err) {
        if (!/already exists/i.test(err.message)) throw err; // another request made it a moment ago
      }
    }
    checked.add(tab);
  }

  /** Data rows of a tab as { values, row } (row = its line number in the sheet). Writes the header if the tab is empty. */
  async function readRows(tab, headers) {
    await ensureTab(tab, headers);
    const body = await call(`${valuesUrl(tab, `A:${lastColumn(headers)}`)}?valueRenderOption=FORMATTED_VALUE`);
    const raw = body.values || [];
    if (raw.length === 0) {
      await writeRow(tab, headers, 1, headers);
      return [];
    }
    const hasHeader = clean(raw[0][0]) === headers[0];
    if (hasHeader && raw[0].length < headers.length) await writeRow(tab, headers, 1, headers); // a tab made before newer columns existed
    const start = hasHeader ? 1 : 0;
    return raw.map((values, i) => ({ values, row: i + 1 })).slice(start).filter((r) => clean(r.values[0]));
  }

  const toAccount = ({ values, row }) => ({
    username: clean(values[0]).toLowerCase(),
    hash: clean(values[1]),
    email: clean(values[2]).toLowerCase(),
    role: clean(values[3]) === 'admin' ? 'admin' : 'staff',
    createdAt: clean(values[4]),
    serviceEmail: clean(values[5]),
    keyEnc: clean(values[6]),
    sheetLink: clean(values[7]),
    row,
  });

  const accountValues = (a) => [
    a.username, a.hash, a.email, a.role, a.createdAt, a.serviceEmail || '', a.keyEnc || '', a.sheetLink || '',
  ];

  async function list() {
    return (await readRows(ACCOUNTS_TAB, ACCOUNT_HEADERS)).map(toAccount);
  }

  /** The account list, reused for a short while so every request doesn't hit Google.
   *  If Google is unreachable the last good list keeps people signed in. */
  async function listCached(maxAgeMs = CACHE_MS) {
    if (cache && now() - cache.at < maxAgeMs) return cache.accounts;
    try {
      const accounts = await list();
      cache = { accounts, at: now() };
      return accounts;
    } catch (err) {
      if (cache) return cache.accounts;
      throw err;
    }
  }

  /** One account by username. A miss re-reads the sheet once (another server instance may have just created it). */
  async function findByUsername(username) {
    const name = clean(username).toLowerCase();
    const find = (accounts) => accounts.find((a) => a.username === name) || null;
    return find(await listCached()) || find(await listCached(REFRESH_MS));
  }

  /** Always reads the sheet (no cache): used by sign-up and password reset. */
  async function findByEmail(email) {
    const mail = clean(email).toLowerCase();
    return (await list()).find((a) => a.email === mail) || null;
  }

  /** Adds an account. Throws SheetsError('conflict') with `.field` = 'username' | 'email' when taken. */
  async function add({ username, hash, email, role }) {
    const name = clean(username).toLowerCase();
    const mail = clean(email).toLowerCase();
    const accounts = await list();
    const taken = (field) => Object.assign(new SheetsError('conflict', `That ${field} is already taken.`, 409), { field });
    if (accounts.some((a) => a.username === name)) throw taken('username');
    if (mail && accounts.some((a) => a.email === mail)) throw taken('email');
    await appendRow(ACCOUNTS_TAB, ACCOUNT_HEADERS, [name, hash, mail, role === 'admin' ? 'admin' : 'staff', new Date(now()).toISOString(), '', '', '']);
    cache = null;
  }

  const appendRow = (tab, headers, values) =>
    call(`${valuesUrl(tab, `A:${lastColumn(headers)}`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
      method: 'POST',
      body: JSON.stringify({ values: [values] }),
    });

  /** True when no account exists yet (the very first account becomes the admin). */
  async function isEmpty() {
    return (await list()).length === 0;
  }

  async function setPassword(username, hash) {
    const account = (await list()).find((a) => a.username === clean(username).toLowerCase());
    if (!account) throw new SheetsError('not-found-account', 'Account not found.', 404);
    await writeRow(ACCOUNTS_TAB, ACCOUNT_HEADERS, account.row, accountValues({ ...account, hash }));
    cache = null;
  }

  /**
   * Saves (or, with null, removes) this account's own Google connection: { serviceEmail, keyEnc, sheetLink }.
   * An account that lives in AUTH_USERS has no row yet; it gets one with no password hash (it can't sign in
   * through the sheet, only through AUTH_USERS as before).
   */
  async function setConnection(username, connection, { role = 'staff' } = {}) {
    const name = clean(username).toLowerCase();
    const c = connection || { serviceEmail: '', keyEnc: '', sheetLink: '' };
    const account = (await list()).find((a) => a.username === name);
    if (account) {
      await writeRow(ACCOUNTS_TAB, ACCOUNT_HEADERS, account.row, accountValues({ ...account, ...c }));
    } else if (connection) {
      await appendRow(ACCOUNTS_TAB, ACCOUNT_HEADERS, [
        name, '', '', role === 'admin' ? 'admin' : 'staff', new Date(now()).toISOString(), c.serviceEmail, c.keyEnc, c.sheetLink,
      ]);
    }
    cache = null;
  }

  /** Deletes a gym's account (the row is blanked), so it can't sign in. Returns whether one was removed. */
  async function removeAccount(username) {
    const account = (await list()).find((a) => a.username === clean(username).toLowerCase());
    if (!account) return false;
    await writeRow(ACCOUNTS_TAB, ACCOUNT_HEADERS, account.row, ACCOUNT_HEADERS.map(() => ''));
    cache = null;
    return true;
  }

  // ---- password reset tokens ----------------------------------------------

  const toReset = ({ values, row }) => ({
    username: clean(values[0]).toLowerCase(),
    tokenHash: clean(values[1]),
    expiresAt: Number(values[2]) || 0,
    createdAt: Number(values[3]) || 0,
    used: clean(values[4]) === 'Yes',
    row,
  });

  async function resets() {
    return (await readRows(RESETS_TAB, RESET_HEADERS)).map(toReset);
  }

  /** True if this person already asked for a reset within the last `withinMs`. Used to ignore rapid repeat requests. */
  async function hasRecentReset(username, withinMs) {
    const name = clean(username).toLowerCase();
    const t = now();
    return (await resets()).some((r) => r.username === name && t - r.createdAt < withinMs);
  }

  const blankReset = (rowNumber) => writeRow(RESETS_TAB, RESET_HEADERS, rowNumber, RESET_HEADERS.map(() => ''));

  /** Keeps ONE row per account: a new request replaces the old one, so earlier links stop working. */
  async function createReset({ username, tokenHash, expiresAt }) {
    const name = clean(username).toLowerCase();
    const [first, ...extra] = (await resets()).filter((r) => r.username === name); // also makes the tab on first use
    const values = [name, tokenHash, expiresAt, now(), ''];
    if (!first) return appendRow(RESETS_TAB, RESET_HEADERS, values);
    await writeRow(RESETS_TAB, RESET_HEADERS, first.row, values);
    for (const old of extra) await blankReset(old.row); // rows piled up by earlier versions
    return undefined;
  }

  /** Forgets this account's reset request (used when the email couldn't be sent). */
  async function removeReset(username) {
    const name = clean(username).toLowerCase();
    for (const r of (await resets()).filter((x) => x.username === name)) await blankReset(r.row);
  }

  /** The unused, unexpired reset for this token hash, or null. */
  async function findReset(tokenHash) {
    const t = now();
    return (await resets()).find((r) => r.tokenHash === tokenHash && !r.used && r.expiresAt > t) || null;
  }

  async function markResetUsed(reset) {
    await writeRow(RESETS_TAB, RESET_HEADERS, reset.row, [reset.username, reset.tokenHash, reset.expiresAt, reset.createdAt, 'Yes']);
  }

  // ---- super admins (the owner's console) ----------------------------------

  let superCache = null; // { list, at }

  const toSuper = ({ values, row }) => ({
    username: clean(values[0]).toLowerCase(),
    email: clean(values[1]).toLowerCase(),
    hash: clean(values[2]), // empty until they choose a password from the emailed link
    createdAt: clean(values[3]),
    inviteHash: clean(values[4]),
    inviteExpires: Number(values[5]) || 0,
    row,
  });
  const superValues = (a) => [a.username, a.email, a.hash || '', a.createdAt || '', a.inviteHash || '', a.inviteExpires || ''];

  /** Every super admin, pending ones (no password yet) included. Always reads the sheet. */
  async function listSuperAdmins() {
    return (await readRows(SUPER_TAB, SUPER_HEADERS)).map(toSuper);
  }

  async function superAdminsCached(maxAgeMs = CACHE_MS) {
    if (superCache && now() - superCache.at < maxAgeMs) return superCache.list;
    try {
      const list = await listSuperAdmins();
      superCache = { list, at: now() };
      return list;
    } catch (err) {
      if (superCache) return superCache.list;
      throw err;
    }
  }

  /** A super admin who has a password (a pending invite can't sign in). Removing the row signs them out within seconds. */
  async function findActiveSuperAdmin(username) {
    const name = clean(username).toLowerCase();
    const find = (list) => list.find((a) => a.username === name && a.hash) || null;
    return find(await superAdminsCached()) || find(await superAdminsCached(REFRESH_MS));
  }

  /** Adds a pending super admin. Throws SheetsError('conflict') when the username or email is already used. */
  async function addSuperAdmin({ username, email }) {
    const name = clean(username).toLowerCase();
    const mail = clean(email).toLowerCase();
    const all = await listSuperAdmins();
    if (all.some((a) => a.username === name || a.email === mail)) {
      throw new SheetsError('conflict', 'That username or email already belongs to a super admin.', 409);
    }
    await appendRow(SUPER_TAB, SUPER_HEADERS, superValues({ username: name, email: mail, createdAt: new Date(now()).toISOString() }));
    superCache = null;
  }

  /** Saves (or, with '' and 0, clears) the one-time set-password link of this super admin. Only its hash is stored. */
  async function setSuperInvite(username, inviteHash, inviteExpires) {
    const admin = (await listSuperAdmins()).find((a) => a.username === clean(username).toLowerCase());
    if (!admin) throw new SheetsError('not-found-account', 'Super admin not found.', 404);
    await writeRow(SUPER_TAB, SUPER_HEADERS, admin.row, superValues({ ...admin, inviteHash, inviteExpires }));
    superCache = null;
  }

  /** The super admin whose unexpired set-password link has this hash, or null. */
  async function findSuperInvite(inviteHash) {
    const t = now();
    return (await listSuperAdmins()).find((a) => a.inviteHash && a.inviteHash === inviteHash && a.inviteExpires > t) || null;
  }

  /** Sets their password and uses up the link in one write, so it can't be used twice. */
  async function setSuperPassword(username, hash) {
    const admin = (await listSuperAdmins()).find((a) => a.username === clean(username).toLowerCase());
    if (!admin) throw new SheetsError('not-found-account', 'Super admin not found.', 404);
    await writeRow(SUPER_TAB, SUPER_HEADERS, admin.row, superValues({ ...admin, hash, inviteHash: '', inviteExpires: 0 }));
    superCache = null;
  }

  // ---- door machines (see adms.js) ------------------------------------------
  // One row per machine: its serial number, the gym (username) it belongs to, a label, and when it last called.

  const toDevice = ({ values, row }) => ({
    serial: clean(values[0]).toUpperCase(),
    username: clean(values[1]).toLowerCase(),
    name: clean(values[2]),
    registeredAt: clean(values[3]),
    lastSeen: clean(values[4]),
    row,
  });
  const deviceValues = (d) => [d.serial, d.username, d.name || '', d.registeredAt || '', d.lastSeen || ''];

  /** Every registered machine. Always reads the sheet. */
  async function listDevices() {
    return (await readRows(DEVICES_TAB, DEVICE_HEADERS)).map(toDevice).filter((d) => d.username);
  }

  let deviceCache = null; // { list, at }
  async function devicesCached(maxAgeMs = CACHE_MS) {
    if (deviceCache && now() - deviceCache.at < maxAgeMs) return deviceCache.list;
    try {
      const list = await listDevices();
      deviceCache = { list, at: now() };
      return list;
    } catch (err) {
      if (deviceCache) return deviceCache.list;
      throw err;
    }
  }

  /** The machine with this serial, or null. A machine polls every few seconds, so this is cached (a miss re-reads once). */
  async function findDevice(serial) {
    const sn = clean(serial).toUpperCase();
    const find = (list) => list.find((d) => d.serial === sn) || null;
    return find(await devicesCached()) || find(await devicesCached(REFRESH_MS));
  }

  /** Registers a machine to a gym. Throws SheetsError('conflict') when that serial already belongs to a gym. */
  async function addDevice({ serial, username, name }) {
    const sn = clean(serial).toUpperCase();
    if ((await listDevices()).some((d) => d.serial === sn)) {
      throw new SheetsError('conflict', 'That machine is already registered.', 409);
    }
    await appendRow(DEVICES_TAB, DEVICE_HEADERS, deviceValues({ serial: sn, username: clean(username).toLowerCase(), name: clean(name), registeredAt: new Date(now()).toISOString() }));
    deviceCache = null;
  }

  /** Unregisters a machine of this gym (a gym can't remove another gym's machine). Returns whether one was removed. */
  async function removeDevice(serial, username) {
    const sn = clean(serial).toUpperCase();
    const device = (await listDevices()).find((d) => d.serial === sn && d.username === clean(username).toLowerCase());
    if (!device) return false;
    await writeRow(DEVICES_TAB, DEVICE_HEADERS, device.row, DEVICE_HEADERS.map(() => ''));
    deviceCache = null;
    return true;
  }

  /** Notes that the machine just called. Written at most every few minutes, never on every poll. */
  async function touchDevice(device, everyMs = 5 * 60_000) {
    const last = Date.parse(device.lastSeen) || 0;
    if (now() - last < everyMs) return;
    const fresh = (await listDevices()).find((d) => d.serial === device.serial);
    if (!fresh) return;
    await writeRow(DEVICES_TAB, DEVICE_HEADERS, fresh.row, deviceValues({ ...fresh, lastSeen: new Date(now()).toISOString() }));
    device.lastSeen = new Date(now()).toISOString(); // the cached object, so the next poll doesn't write again
  }

  // ---- staff logins of one gym (see staff.js; this store is then made for the GYM's sheet) ----------------
  // `Gym` matters when several gyms share the default sheet: a gym only ever sees its own rows.
  // A staff member created from an invite has no password hash until they open the emailed link.

  const toStaff = ({ values, row }) => ({
    username: clean(values[0]).toLowerCase(),
    hash: clean(values[1]),
    name: clean(values[2]),
    createdAt: clean(values[3]),
    gym: clean(values[4]).toLowerCase(),
    phone: clean(values[5]),
    email: clean(values[6]).toLowerCase(),
    role: ['manager', 'trainer', 'housekeeping'].includes(clean(values[7])) ? clean(values[7]) : 'trainer',
    inviteHash: clean(values[8]),
    inviteExpires: Number(values[9]) || 0,
    row,
  });
  const staffValues = (x) => [
    x.username, x.hash || '', x.name || '', x.createdAt || '', x.gym, x.phone || '', x.email || '', x.role,
    x.inviteHash || '', x.inviteExpires || '',
  ];

  async function listStaff(gym) {
    const g = clean(gym).toLowerCase();
    return (await readRows(STAFF_TAB, STAFF_HEADERS)).map(toStaff).filter((x) => x.gym === g);
  }

  let staffCache = null; // { gym, list, at }
  async function staffCached(gym, maxAgeMs = CACHE_MS) {
    const g = clean(gym).toLowerCase();
    if (staffCache && staffCache.gym === g && now() - staffCache.at < maxAgeMs) return staffCache.list;
    try {
      const list = await listStaff(g);
      staffCache = { gym: g, list, at: now() };
      return list;
    } catch (err) {
      if (staffCache && staffCache.gym === g) return staffCache.list;
      throw err;
    }
  }

  /** A staff login of this gym, or null. Removing the row signs them out within seconds. */
  async function findStaff(gym, username) {
    const name = clean(username).toLowerCase();
    const find = (list) => list.find((x) => x.username === name) || null;
    return find(await staffCached(gym)) || find(await staffCached(gym, REFRESH_MS));
  }

  /**
   * Adds a staff member (no password yet). Throws SheetsError('conflict') with `.field` = 'username' | 'email'
   * when this gym already has them. `username` may be taken by someone else: the caller picks a free one first
   * (see uniqueUsername in staff.js).
   */
  async function addStaff({ gym, username, name, phone, email, role }) {
    const user = clean(username).toLowerCase();
    const mail = clean(email).toLowerCase();
    const all = await listStaff(gym);
    const taken = (field) => Object.assign(new SheetsError('conflict',
      field === 'email' ? 'A staff member with that email already exists.' : 'That username is already taken.', 409), { field });
    if (all.some((x) => x.username === user)) throw taken('username');
    if (mail && all.some((x) => x.email === mail)) throw taken('email');
    await appendRow(STAFF_TAB, STAFF_HEADERS, staffValues({
      username: user, name: clean(name), phone: clean(phone), email: mail, role,
      createdAt: new Date(now()).toISOString(), gym: clean(gym).toLowerCase(),
    }));
    staffCache = null;
  }

  async function staffRowOf(gym, username) {
    const x = (await listStaff(gym)).find((m) => m.username === clean(username).toLowerCase());
    if (!x) throw new SheetsError('not-found-account', 'Staff member not found.', 404);
    return x;
  }

  /** Saves (or, with '' and 0, clears) the one-time create-your-password link. Only its hash is stored. */
  async function setStaffInvite(gym, username, inviteHash, inviteExpires) {
    const x = await staffRowOf(gym, username);
    await writeRow(STAFF_TAB, STAFF_HEADERS, x.row, staffValues({ ...x, inviteHash, inviteExpires }));
    staffCache = null;
  }

  /** The staff member whose unexpired link has this hash, or null. */
  async function findStaffInvite(gym, inviteHash) {
    const t = now();
    return (await listStaff(gym)).find((x) => x.inviteHash && x.inviteHash === inviteHash && x.inviteExpires > t) || null;
  }

  /** Sets their password and uses up the link in one write, so it can't be used twice. */
  async function setStaffPassword(gym, username, hash) {
    const x = await staffRowOf(gym, username);
    await writeRow(STAFF_TAB, STAFF_HEADERS, x.row, staffValues({ ...x, hash, inviteHash: '', inviteExpires: 0 }));
    staffCache = null;
  }

  async function setStaffRole(gym, username, role) {
    const x = await staffRowOf(gym, username);
    await writeRow(STAFF_TAB, STAFF_HEADERS, x.row, staffValues({ ...x, role }));
    staffCache = null;
  }

  /** Deletes a staff login (the row is blanked). Returns whether one was removed. */
  async function removeStaff(gym, username) {
    const x = (await listStaff(gym)).find((m) => m.username === clean(username).toLowerCase());
    if (!x) return false;
    await writeRow(STAFF_TAB, STAFF_HEADERS, x.row, STAFF_HEADERS.map(() => ''));
    staffCache = null;
    return true;
  }

  // ---- notices from the manager to the staff (the gym's own sheet again) ------------------------------

  const toNotice = ({ values, row }) => ({
    gym: clean(values[0]).toLowerCase(),
    createdAt: clean(values[1]),
    title: clean(values[2]),
    message: String(values[3] ?? '').trim(),
    by: clean(values[4]),
    row,
  });

  /** This gym's notices, newest first. */
  async function listNotices(gym) {
    const g = clean(gym).toLowerCase();
    return (await readRows(NOTICES_TAB, NOTICE_HEADERS)).map(toNotice).filter((n) => n.gym === g)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async function addNotice({ gym, title, message, by }) {
    await readRows(NOTICES_TAB, NOTICE_HEADERS); // makes the tab and its header on first use
    await appendRow(NOTICES_TAB, NOTICE_HEADERS, [
      clean(gym).toLowerCase(), new Date(now()).toISOString(), clean(title), String(message ?? '').trim(), clean(by),
    ]);
  }

  /** Deletes the notice made at `createdAt` (its id). Returns whether one was removed. */
  async function removeNotice(gym, createdAt) {
    const n = (await listNotices(gym)).find((m) => m.createdAt === clean(createdAt));
    if (!n) return false;
    await writeRow(NOTICES_TAB, NOTICE_HEADERS, n.row, NOTICE_HEADERS.map(() => ''));
    return true;
  }

  // ---- the SMS texts of one gym (Settings; the gym's own sheet) ---------------------------------------

  /** The gym's settings (see smsTemplate.js), with the defaults where nothing is saved. */
  async function getSmsSettings(gym) {
    const g = clean(gym).toLowerCase();
    const v = (await readRows(SMS_TAB, SMS_HEADERS)).find((r) => clean(r.values[0]).toLowerCase() === g)?.values || [];
    const autoBefore = clean(v[4]) === 'Yes';
    return {
      autoBefore,
      beforeDays: Number(v[7]) || (autoBefore ? 1 : DEFAULT_SMS_SETTINGS.beforeDays), // older rows meant "the day before"
      autoAfter: clean(v[5]) === 'Yes',
      every: Number(v[8]) === 2 ? 2 : 1,
      afterDays: Number(v[6]) || DEFAULT_SMS_SETTINGS.afterDays,
      gymName: clean(v[9]),
      appName: clean(v[10]),
    };
  }

  async function setSmsSettings(gym, s) {
    const g = clean(gym).toLowerCase();
    const found = (await readRows(SMS_TAB, SMS_HEADERS)).find((r) => clean(r.values[0]).toLowerCase() === g);
    const values = [
      g, '', '', new Date(now()).toISOString(), s.autoBefore ? 'Yes' : '', s.autoAfter ? 'Yes' : '', s.afterDays,
      s.beforeDays, s.every, s.gymName, s.appName,
    ];
    if (found) await writeRow(SMS_TAB, SMS_HEADERS, found.row, values);
    else await appendRow(SMS_TAB, SMS_HEADERS, values);
  }

  /** The ids of the members this gym has already sent an automatic SMS to on `date` (YYYY-MM-DD). */
  async function smsSentOn(gym, date) {
    const g = clean(gym).toLowerCase();
    return new Set((await readRows(SMS_LOG_TAB, SMS_LOG_HEADERS))
      .filter((r) => clean(r.values[0]).toLowerCase() === g && clean(r.values[1]) === date)
      .map((r) => clean(r.values[2])));
  }

  /** How many SMS this gym has sent: { total, auto, manual, thisMonth, lastDate }. `month` is YYYY-MM. */
  async function countSms(gym, month) {
    const g = clean(gym).toLowerCase();
    const rows = (await readRows(SMS_LOG_TAB, SMS_LOG_HEADERS)).filter((r) => clean(r.values[0]).toLowerCase() === g);
    const dates = rows.map((r) => clean(r.values[1]));
    const auto = rows.filter((r) => clean(r.values[3]) === 'Auto').length;
    return {
      total: dates.length,
      auto,
      manual: dates.length - auto, // rows from before the Type column were all sent by hand
      thisMonth: dates.filter((d) => d.startsWith(month)).length,
      lastDate: dates.sort().at(-1) || '',
    };
  }

  async function logSms(gym, date, ids, type = 'Manual') {
    await call(`${valuesUrl(SMS_LOG_TAB, 'A:D')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
      method: 'POST',
      body: JSON.stringify({ values: ids.map((id) => [clean(gym).toLowerCase(), date, id, type]) }),
    });
  }

  // ---- which gyms may send automatic SMS (the server sheet; only the super admin changes it) ----------

  const autoSmsRows = () => readRows(AUTO_SMS_TAB, AUTO_SMS_HEADERS);

  /** The usernames of the gyms that may send automatic SMS. */
  async function listAutoSmsGyms() {
    return [...new Set((await autoSmsRows()).map((r) => clean(r.values[0]).toLowerCase()))];
  }

  async function setAutoSms(gym, on) {
    const g = clean(gym).toLowerCase();
    const found = (await autoSmsRows()).filter((r) => clean(r.values[0]).toLowerCase() === g);
    if (on && !found.length) await appendRow(AUTO_SMS_TAB, AUTO_SMS_HEADERS, [g, new Date(now()).toISOString()]);
    if (!on) for (const r of found) await writeRow(AUTO_SMS_TAB, AUTO_SMS_HEADERS, r.row, ['', '']);
  }

  return {
    listAutoSmsGyms, setAutoSms,
    getSmsSettings, setSmsSettings, smsSentOn, countSms, logSms,
    listStaff, findStaff, addStaff, setStaffInvite, findStaffInvite, setStaffPassword, setStaffRole, removeStaff,
    listNotices, addNotice, removeNotice,
    listDevices, findDevice, addDevice, removeDevice, touchDevice,
    list, listCached, findByUsername, findByEmail, add, isEmpty, setPassword, setConnection,
    removeAccount, hasRecentReset, createReset, removeReset, findReset, markResetUsed,
    listSuperAdmins, findActiveSuperAdmin, addSuperAdmin, setSuperInvite, findSuperInvite, setSuperPassword,
  };
}

let shared = null;
let override; // tests only: a store backed by a fake Google (null = "not configured")
export function setAccountStoreForTests(store) { override = store; }

/** The accounts store, or null when GOOGLE_SHEET_ID_server isn't set (accounts then stay in AUTH_USERS). */
export function getAccountStore(env = process.env) {
  if (override !== undefined) return override;
  const config = readAccountsConfig(env);
  if (!config.ok) return null;
  const fingerprint = `${config.email}|${config.sheetId}|${config.key.length}`;
  if (!shared || shared.fingerprint !== fingerprint) shared = { fingerprint, store: createAccountStore(config) };
  return shared.store;
}
