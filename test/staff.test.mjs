// A gym's staff: the manager enters name, phone, email and role; the person gets an emailed link to create
// their own password. Staff live in the manager's own sheet and sign in as username@gym.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { createAccountStore, setAccountStoreForTests } from '../api/_lib/accounts.js';
import { setStaffStoreForTests, splitStaffLogin, uniqueUsername, hasFullAccess, staffView } from '../api/_lib/staff.js';
import { COOKIE_NAME, hashPassword, createToken } from '../api/_lib/auth.js';
import { setMailTransportForTests } from '../api/_lib/mailer.js';
import { staffInviteEmail } from '../api/_lib/emailTemplates.js';
import login from '../api/login.js';
import me from '../api/me.js';
import connection from '../api/connection.js';
import reset from '../api/reset-password.js';
import members from '../api/members.js';
import history from '../api/history.js';
import { makeFakeGoogle } from './fakeGoogle.mjs';

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const serverCfg = { ok: true, email: 'bot@project.iam.gserviceaccount.com', key: privateKey, sheetId: 's'.repeat(30) };
let sheetNo = 0; // each test gets its own gym sheet, so the server's cached store never points at an old fake
const SECRET = 'x'.repeat(40);

const mockRes = () => {
  const res = { headers: {}, statusCode: 200, body: undefined };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (b) => { res.body = b; return res; };
  return res;
};
const call = (handler, method, { body, url = '/api/x', cookie } = {}) => {
  const res = mockRes();
  return handler({ method, url, headers: cookie ? { cookie } : {}, socket: {}, body }, res).then(() => res);
};
const cookieFor = (user) => `${COOKIE_NAME}=${createToken(user, SECRET)}`;
const STAFF = '/api/connection?staff=1';
const NOTICES = '/api/connection?notices=1';

async function withGym(fn) {
  const gymCfg = { ok: true, email: serverCfg.email, key: privateKey, sheetId: `g${String(++sheetNo).padStart(2, '0')}`.padEnd(30, 'g') };
  const serverFake = makeFakeGoogle(serverCfg, { hasTab: false });
  const gymFake = makeFakeGoogle(gymCfg, { hasTab: true });
  const accounts = createAccountStore(serverCfg, serverFake.fetchImpl);
  const staffStore = createAccountStore(gymCfg, gymFake.fetchImpl);
  setAccountStoreForTests(accounts);
  setStaffStoreForTests(() => staffStore);
  const mail = { sent: [], fail: false };
  setMailTransportForTests({
    sendMail: async (m) => { if (mail.fail) throw new Error('mail server said no'); mail.sent.push(m); },
  });
  const saved = { ...process.env };
  const realFetch = globalThis.fetch;
  globalThis.fetch = gymFake.fetchImpl; // the members and history endpoints read the default gym sheet
  Object.assign(process.env, {
    APP_URL: 'https://gym.example.com', AUTH_SECRET: SECRET, AUTH_USERS: '', GOOGLE_SERVICE_ACCOUNT_EMAIL: serverCfg.email,
    GOOGLE_PRIVATE_KEY: privateKey, GOOGLE_SHEET_ID_server: serverCfg.sheetId,
    GOOGLE_SHEET_ID: gymCfg.sheetId,
  });
  await accounts.add({ username: 'irongym', hash: hashPassword('Manager-Pass1!'), email: 'm@gym.com', role: 'admin' });
  await accounts.add({ username: 'othergym', hash: hashPassword('Manager-Pass2!'), email: 'o@gym.com', role: 'admin' });
  try {
    await fn({ gymFake, serverFake, accounts, mail });
  } finally {
    globalThis.fetch = realFetch;
    setAccountStoreForTests(undefined);
    setStaffStoreForTests(undefined);
    setMailTransportForTests(null);
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  }
}

const person = (over = {}) => ({ name: 'Ravi Kumar', phone: '98765 43210', email: 'Ravi@Gmail.com', role: 'trainer', ...over });
const add = (over, cookie = cookieFor('irongym')) => call(connection, 'POST', { url: STAFF, cookie, body: person(over) });
const tokenIn = (m) => /invite=([\w-]+)&gym=/.exec(m.text)[1];

/** Adds someone, opens the emailed link, sets a password. Returns the signed-in cookie. */
async function onboard(mail, over = {}, password = 'Staff-Pass1!') {
  await add(over);
  const m = mail.sent.at(-1);
  const done = await call(reset, 'POST', { body: { token: tokenIn(m), gym: 'irongym', password } });
  assert.equal(done.statusCode, 200);
  const ok = await call(login, 'POST', { body: { username: done.body.login, password } });
  assert.equal(ok.statusCode, 200);
  return { cookie: ok.headers['set-cookie'].split(';')[0], session: ok.body, login: done.body.login };
}

test('helpers: login split, usernames, role rules', () => {
  assert.deepEqual(splitStaffLogin(' Ravi.Kumar@IronGym '), { staff: 'ravi.kumar', gym: 'irongym' });
  for (const bad of ['ravi', '@gym', 'ravi@', 'a@b@c', '']) assert.equal(splitStaffLogin(bad), null, bad);
  assert.equal(uniqueUsername('Ravi Kumar', new Set()), 'ravi.kumar');
  assert.equal(uniqueUsername('Ravi Kumar', new Set(['ravi.kumar'])), 'ravi.kumar2');
  assert.equal(uniqueUsername('  Zoë   O\'Neil ', new Set()), 'zoe.o.neil');
  assert.match(uniqueUsername('Al', new Set()), /^[a-z0-9][a-z0-9._-]{2,31}$/);
  assert.match(uniqueUsername('日本', new Set()), /^[a-z0-9][a-z0-9._-]{2,31}$/);
  assert.ok(hasFullAccess({ user: 'irongym' }) && hasFullAccess({ staffRole: 'manager' }));
  assert.ok(!hasFullAccess({ staffRole: 'trainer' }) && !hasFullAccess({ staffRole: 'housekeeping' }));

  const full = [
    { id: 'GYM-001', name: 'Asha', phone: '919876500000', fee: 500, expiryDate: '2027-01-02', gymPackage: 'Basic Gym', email: 'a@x.co' },
    { id: 'GYM-002', name: 'Bina', expiryDate: '2026-01-01', gymPackage: '' },
    { id: 'GYM-003', name: 'Chet', expiryDate: '2027-01-02', inactive: true },
  ];
  const house = staffView(full, { staffRole: 'housekeeping' }, '2026-12-30');
  assert.deepEqual(house, [{ id: 'GYM-001', name: 'Asha', active: true }, { id: 'GYM-002', name: 'Bina', active: false }, { id: 'GYM-003', name: 'Chet', active: false }]);
  const trainer = staffView(full, { staffRole: 'trainer' }, '2026-12-30');
  assert.deepEqual(Object.keys(trainer[0]), ['id', 'name', 'active', 'gymPackage']);
  assert.ok(trainer[1].gymPackage);
});

test('the invite email says who wants to register you, as what, with a create-password button', () => {
  const mail = staffInviteEmail({ gymName: 'Irongym', name: 'Ravi <b>', role: 'Trainer', username: 'ravi.kumar', link: 'https://gym.example.com/?invite=abc&gym=irongym', hours: 72 });
  assert.match(mail.html, /Irongym<\/strong> wants to register you as a <strong>Trainer<\/strong> here/);
  assert.match(mail.html, /Click here to create your password/);
  assert.match(mail.html, /All rights reserved/);
  assert.ok(!mail.html.includes('Ravi <b>'), 'names are escaped');
  assert.match(mail.text, /wants to register you as a Trainer here/);
  assert.match(mail.text, /3 days/);
  assert.match(mail.html, /ravi\.kumar@irongym/);
});

test('adding staff: no password asked, details saved in the gym sheet, an invite is emailed', () => withGym(async ({ gymFake, serverFake, mail }) => {
  const res = await add();
  assert.equal(res.statusCode, 201);
  assert.deepEqual(res.body.staff.map((s) => [s.login, s.role, s.status]), [['ravi.kumar@irongym', 'trainer', 'invited']]);

  const rows = gymFake.state.tabs.get('Staff');
  assert.equal(rows[1][0], 'ravi.kumar');
  assert.equal(rows[1][1], ''); // no password yet
  assert.equal(rows[1][2], 'Ravi Kumar');
  assert.equal(rows[1][5], '+91 98765 43210');
  assert.equal(rows[1][6], 'ravi@gmail.com');
  assert.equal(rows[1][7], 'trainer');
  assert.match(rows[1][8], /^[0-9a-f]{64}$/); // only the hash of the link
  assert.ok(!serverFake.state.tabs.has('Staff'));

  assert.equal(mail.sent.length, 1);
  assert.equal(mail.sent[0].to, 'ravi@gmail.com');
  assert.match(mail.sent[0].html, /wants to register you as a <strong>Trainer<\/strong>/);
  const token = tokenIn(mail.sent[0]);
  assert.ok(!JSON.stringify(rows).includes(token), 'the link itself is never stored');
  assert.match(mail.sent[0].text, /https:\/\/gym\.example\.com\/\?invite=/);
}));

test('an invited person cannot sign in until they create a password; the link works once', () => withGym(async ({ mail }) => {
  await add();
  const token = tokenIn(mail.sent[0]);
  assert.equal((await call(login, 'POST', { body: { username: 'ravi.kumar@irongym', password: 'Staff-Pass1!' } })).statusCode, 401);

  assert.equal((await call(reset, 'POST', { body: { token, gym: 'irongym', password: 'weak' } })).statusCode, 400);
  assert.equal((await call(reset, 'POST', { body: { token, gym: 'othergym', password: 'Staff-Pass1!' } })).statusCode, 400);
  assert.equal((await call(reset, 'POST', { body: { token: 'x'.repeat(43), gym: 'irongym', password: 'Staff-Pass1!' } })).statusCode, 400);

  const done = await call(reset, 'POST', { body: { token, gym: 'IronGym', password: 'Staff-Pass1!' } });
  assert.deepEqual(done.body, { ok: true, login: 'ravi.kumar@irongym' });
  assert.equal((await call(reset, 'POST', { body: { token, gym: 'irongym', password: 'Other-Pass2!' } })).statusCode, 400, 'second use');

  const ok = await call(login, 'POST', { body: { username: 'Ravi.Kumar@IronGym', password: 'Staff-Pass1!' } });
  assert.deepEqual(ok.body, { user: 'ravi.kumar@irongym', role: 'staff', gym: 'irongym', staffRole: 'trainer', name: 'Ravi Kumar' });
}));

test('an expired link is refused; Resend makes a new one', () => withGym(async ({ mail, accounts }) => {
  await add();
  const old = tokenIn(mail.sent[0]);
  const store = (await import('../api/_lib/staff.js')).staffStoreFor;
  const staffStore = await store('irongym');
  await staffStore.setStaffInvite('irongym', 'ravi.kumar', (await staffStore.listStaff('irongym'))[0].inviteHash, Date.now() - 1000);
  assert.equal((await call(reset, 'POST', { body: { token: old, gym: 'irongym', password: 'Staff-Pass1!' } })).statusCode, 400);

  const again = await call(connection, 'PUT', { url: STAFF, cookie: cookieFor('irongym'), body: { username: 'ravi.kumar', resend: true } });
  assert.equal(again.statusCode, 200);
  assert.equal(mail.sent.length, 2);
  const fresh = tokenIn(mail.sent[1]);
  assert.notEqual(fresh, old);
  assert.equal((await call(reset, 'POST', { body: { token: fresh, gym: 'irongym', password: 'Staff-Pass1!' } })).statusCode, 200);
}));

test('if the email cannot be sent, nobody is added', () => withGym(async ({ gymFake, mail }) => {
  mail.fail = true;
  const res = await add();
  assert.equal(res.statusCode, 502);
  assert.match(res.body.error, /could not be sent/);
  const rows = gymFake.state.tabs.get('Staff') || [];
  assert.ok(rows.slice(1).every((r) => !r[0]), 'row removed again');
  assert.equal((await call(connection, 'GET', { url: STAFF, cookie: cookieFor('irongym') })).body.staff.length, 0);
}));

test('bad details are refused: missing name, phone, email, unknown role, duplicate email', () => withGym(async () => {
  assert.equal((await add({ name: ' ' })).statusCode, 400);
  assert.equal((await add({ phone: '123' })).statusCode, 400);
  assert.equal((await add({ email: 'nope' })).statusCode, 400);
  assert.equal((await add({ role: 'owner' })).statusCode, 400);
  assert.equal((await add({ role: undefined })).statusCode, 400);
  assert.equal((await add()).statusCode, 201);
  assert.equal((await add({ name: 'Someone Else' })).statusCode, 409); // same email
  const twin = await add({ email: 'twin@gmail.com' }); // same name, new email: gets a free username
  assert.equal(twin.statusCode, 201);
  assert.deepEqual(twin.body.staff.map((s) => s.username), ['ravi.kumar', 'ravi.kumar2']);
}));

test('Manager = full access; Trainer and House Keeping = short member list, read-only', () => withGym(async ({ mail }) => {
  const boss = await onboard(mail, { name: 'Mona Manager', email: 'mona@gmail.com', role: 'manager' });
  const trainer = await onboard(mail, { name: 'Tara Trainer', email: 'tara@gmail.com', role: 'trainer' });
  const house = await onboard(mail, { name: 'Hari House', email: 'hari@gmail.com', role: 'housekeeping' });
  assert.deepEqual([boss.session.role, trainer.session.role, house.session.role], ['admin', 'staff', 'staff']);

  const get = (handler, cookie, url) => call(handler, 'GET', { cookie, url });
  // members
  assert.equal((await get(members, boss.cookie)).statusCode, 200);
  assert.equal((await get(members, trainer.cookie)).statusCode, 200);
  assert.equal((await get(members, house.cookie)).statusCode, 200);
  for (const who of [trainer, house]) {
    assert.equal((await get(members, who.cookie, '/api/members?photo=GYM-001')).statusCode, 403);
  }
  assert.equal((await call(members, 'DELETE', { cookie: house.cookie, body: { id: 'GYM-001' } })).statusCode, 403);
  for (const method of ['POST', 'PUT', 'DELETE']) {
    assert.equal((await call(members, method, { cookie: trainer.cookie, body: { members: [], member: {}, id: 'GYM-001' } })).statusCode, 403, method);
  }
  // monthly records
  assert.equal((await get(history, boss.cookie)).statusCode, 200);
  assert.equal((await get(history, trainer.cookie)).statusCode, 403);
  assert.equal((await get(history, house.cookie)).statusCode, 403);
  // staff management
  assert.equal((await get(connection, boss.cookie, STAFF)).statusCode, 200);
  assert.equal((await get(connection, trainer.cookie, STAFF)).statusCode, 403);
  assert.equal((await get(connection, house.cookie, STAFF)).statusCode, 403);
  assert.equal((await get(connection, trainer.cookie, '/api/connection')).statusCode, 403);
  assert.equal((await get(connection, boss.cookie, '/api/connection')).statusCode, 200);
}));

test('notices: managers post, everyone signed in can read, House Keeping cannot post', () => withGym(async ({ mail }) => {
  const house = await onboard(mail, { name: 'Hari House', email: 'hari@gmail.com', role: 'housekeeping' });
  const owner = cookieFor('irongym');

  assert.equal((await call(connection, 'POST', { url: NOTICES, cookie: house.cookie, body: { title: 'Hi' } })).statusCode, 403);
  const made = await call(connection, 'POST', { url: NOTICES, cookie: owner, body: { title: 'Deep clean', message: 'Mop the cardio floor before 6am.' } });
  assert.equal(made.statusCode, 201);
  assert.equal((await call(connection, 'POST', { url: NOTICES, cookie: owner, body: { title: '' } })).statusCode, 400);

  const seen = await call(connection, 'GET', { url: NOTICES, cookie: house.cookie });
  assert.deepEqual(seen.body.notices.map((n) => [n.title, n.message, n.by]), [['Deep clean', 'Mop the cardio floor before 6am.', 'irongym']]);
  const other = await call(connection, 'GET', { url: NOTICES, cookie: cookieFor('othergym') });
  assert.deepEqual(other.body.notices, [], 'another gym on the same sheet sees nothing');

  const id = seen.body.notices[0].id;
  assert.equal((await call(connection, 'DELETE', { url: `${NOTICES}&id=${encodeURIComponent(id)}`, cookie: house.cookie })).statusCode, 403);
  assert.equal((await call(connection, 'DELETE', { url: `${NOTICES}&id=${encodeURIComponent(id)}`, cookie: owner })).body.notices.length, 0);
}));

test('role change, removal signs them out, and nobody removes or demotes themselves', () => withGym(async ({ mail }) => {
  const boss = await onboard(mail, { name: 'Mona Manager', email: 'mona@gmail.com', role: 'manager' });
  const tara = await onboard(mail, { name: 'Tara Trainer', email: 'tara@gmail.com', role: 'trainer' });
  assert.equal((await call(members, 'GET', { cookie: tara.cookie })).statusCode, 200);

  const promoted = await call(connection, 'PUT', { url: STAFF, cookie: boss.cookie, body: { username: 'tara.trainer', role: 'housekeeping' } });
  assert.equal(promoted.statusCode, 200);
  const asHouse = await call(members, 'GET', { cookie: tara.cookie });
  assert.ok(asHouse.body.members.every((m) => !('gymPackage' in m) && !('phone' in m)), 'the new role applies at once');

  assert.equal((await call(connection, 'DELETE', { url: `${STAFF}&username=mona.manager`, cookie: boss.cookie })).statusCode, 400);
  assert.equal((await call(connection, 'PUT', { url: STAFF, cookie: boss.cookie, body: { username: 'mona.manager', role: 'trainer' } })).statusCode, 400);

  assert.equal((await call(connection, 'DELETE', { url: `${STAFF}&username=tara.trainer`, cookie: boss.cookie })).statusCode, 200);
  assert.equal((await call(me, 'GET', { cookie: tara.cookie })).statusCode, 401);
}));

test('one gym never sees or removes another gym\'s staff when they share a sheet', () => withGym(async () => {
  await add();
  const other = await call(connection, 'GET', { url: STAFF, cookie: cookieFor('othergym') });
  assert.deepEqual(other.body.staff, []);
  assert.equal((await call(connection, 'DELETE', { url: `${STAFF}&username=ravi.kumar`, cookie: cookieFor('othergym') })).statusCode, 404);
}));
