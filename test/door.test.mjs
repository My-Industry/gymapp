// The door machine: what it says (ADMS text), what we save, and the pages that show it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { createAccountStore, setAccountStoreForTests } from '../api/_lib/accounts.js';
import { handshakeText, parseAttlog } from '../api/_lib/adms.js';
import door, { hooks } from '../api/door.js';
import login from '../api/login.js';
import signup from '../api/signup.js';
import { HEADERS, memberToRow } from '../src/lib/backup/rows.js';
import {
  findMemberByPin, formatClock, howVerified, machineUserId, normalizeSerial, peopleOn, pinFromMemberId, shiftDay,
} from '../src/lib/checkins.js';
import { isAndroidBrowser } from '../src/lib/mobileApp.js';
import { makeFakeGoogle } from './fakeGoogle.mjs';

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const serverConfig = { ok: true, email: 'bot@project.iam.gserviceaccount.com', key: privateKey, sheetId: 's'.repeat(30) };
const gymConfig = { ...serverConfig, sheetId: 'g'.repeat(30) };
const TODAY = '2026-12-15';

const member = (n, extra = {}) => ({
  id: `GYM-${String(n).padStart(3, '0')}`, name: `Member ${n}`, phone: `9198765${10000 + n}`, plan: 'Monthly',
  gymPackage: 'Basic Gym', fee: 1500, startDate: '2026-12-01', expiryDate: '2027-01-01', whatsappConsent: true,
  dateOfBirth: '', weightKg: null, heightCm: null, email: '', createdAt: '2026-12-01T10:00:00.000Z', ...extra,
});

function mockRes() {
  const res = { headers: {}, statusCode: 200, body: undefined };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (b) => { res.body = b; return res; };
  res.send = (b) => { res.body = b; return res; };
  return res;
}
const call = async (method, url, { body, cookie = '' } = {}) => {
  const res = mockRes();
  await door({ method, url, headers: { cookie }, body, socket: { remoteAddress: '203.0.113.9' } }, res);
  return res;
};
const machine = (name, method, serial, extra = '', body) => call(method, `/api/door?machine=${name}&SN=${serial}${extra}`, { body });

async function withGym(fn) {
  const server = makeFakeGoogle(serverConfig, { hasTab: false });
  const gym = makeFakeGoogle(gymConfig, { rows: [HEADERS, memberToRow(member(1)), memberToRow(member(42))], today: TODAY });
  setAccountStoreForTests(createAccountStore(serverConfig, server.fetchImpl));
  const savedEnv = { ...process.env };
  const savedStoreFor = hooks.storeFor;
  Object.assign(process.env, {
    AUTH_SECRET: 'x'.repeat(40), AUTH_USERS: '', GOOGLE_SERVICE_ACCOUNT_EMAIL: serverConfig.email,
    GOOGLE_PRIVATE_KEY: privateKey, GOOGLE_SHEET_ID_server: serverConfig.sheetId,
  });
  hooks.storeFor = async () => gym.store;
  try {
    const send = async (handler, body) => {
      const res = mockRes();
      await handler({ method: 'POST', headers: {}, socket: { remoteAddress: '203.0.113.9' }, body }, res);
      return res;
    };
    await send(signup, { acceptedTerms: true, username: 'owner', password: 'Correct-Horse1!', email: 'owner@gmail.com' });
    const cookie = (await send(login, { username: 'owner', password: 'Correct-Horse1!' })).headers['set-cookie'].split(';')[0];
    await fn({ server, gym, cookie, send });
  } finally {
    hooks.storeFor = savedStoreFor;
    setAccountStoreForTests(undefined);
    for (const k of Object.keys(process.env)) if (!(k in savedEnv)) delete process.env[k];
    Object.assign(process.env, savedEnv);
  }
}

test('User IDs are the number in the member ID', () => {
  assert.equal(pinFromMemberId('GYM-007'), '7');
  assert.equal(pinFromMemberId('GYM-000042'), '42');
  assert.equal(machineUserId('GYM-1000'), '1000');
  assert.equal(pinFromMemberId('abc'), '');
  const members = [member(7), member(42)];
  assert.equal(findMemberByPin(members, '42').id, 'GYM-042');
  assert.equal(findMemberByPin(members, '0042').id, 'GYM-042');
  assert.equal(findMemberByPin(members, '9'), null);
  assert.equal(findMemberByPin(members, 'x'), null);
});

test('serial numbers and small helpers', () => {
  assert.equal(normalizeSerial(' cexa1234567 '), 'CEXA1234567');
  assert.equal(normalizeSerial('no spaces here'), '');
  assert.equal(normalizeSerial('abc'), '');
  assert.equal(howVerified('1'), 'Fingerprint');
  assert.equal(howVerified('15'), 'Face');
  assert.equal(howVerified('99'), 'Other');
  assert.equal(formatClock('14:05:09'), '2:05 pm');
  assert.equal(formatClock('00:30:00'), '12:30 am');
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDay('2026-03-01', -1), '2026-02-28');
});

test('the upload is read line by line; bad and ancient lines are skipped but counted', () => {
  const body = [
    '1\t2026-12-15 06:30:01\t0\t1\t0\t0',
    '42\t2026-12-15 07:00:00\t0\t15',
    'abc\t2026-12-15 07:00:00\t0\t1',
    '5\tnot a time\t0\t1',
    '6\t2026-01-01 07:00:00\t0\t1', // far older than a month
    '',
  ].join('\r\n');
  const { entries, total } = parseAttlog(body, { today: TODAY });
  assert.equal(total, 5);
  assert.deepEqual(entries, [
    { pin: '1', date: '2026-12-15', time: '06:30:01', verify: '1' },
    { pin: '42', date: '2026-12-15', time: '07:00:00', verify: '15' },
  ]);
  assert.match(handshakeText('SN1'), /^GET OPTION FROM: SN1\n/);
});

test('people on a day: each once, with first/last time and scan count', () => {
  const e = (time, memberId, pin, name) => ({ date: TODAY, time, memberId, pin, name });
  const people = peopleOn([e('06:30:00', 'GYM-001', '1', 'A'), e('09:00:00', 'GYM-001', '1', 'A'), e('07:00:00', '', '9', '')]);
  assert.equal(people.length, 2);
  assert.deepEqual(people.map((p) => [p.name, p.first, p.last, p.scans]), [
    ['Unknown (User ID 9)', '07:00:00', '07:00:00', 1],
    ['A', '06:30:00', '09:00:00', 2],
  ]);
});

test('an unregistered machine is refused; a registered one is greeted', async () => {
  await withGym(async ({ cookie }) => {
    assert.equal((await machine('cdata', 'GET', 'CEXA12345678')).statusCode, 403);
    assert.equal((await machine('cdata', 'GET', '')).statusCode, 400);

    const added = await call('POST', '/api/door', { cookie, body: { serial: 'cexa12345678', name: 'Front door' } });
    assert.equal(added.statusCode, 200);
    assert.equal(added.body.devices[0].serial, 'CEXA12345678');

    const hello = await machine('cdata', 'GET', 'CEXA12345678');
    assert.equal(hello.statusCode, 200);
    assert.match(hello.body, /^GET OPTION FROM: CEXA12345678/);
    assert.equal(hello.headers['content-type'], 'text/plain');
    assert.equal((await machine('getrequest', 'GET', 'CEXA12345678')).body, 'OK');
  });
});

test('entries are saved to the gym sheet, matched to members, never twice', async () => {
  await withGym(async ({ gym, cookie }) => {
    await call('POST', '/api/door', { cookie, body: { serial: 'CEXA12345678', name: 'Front door' } });
    const upload = '1\t2026-12-15 06:30:01\t0\t1\n42\t2026-12-15 07:00:00\t0\t15\n77\t2026-12-15 07:05:00\t0\t1\n';

    const first = await machine('cdata', 'POST', 'CEXA12345678', '&table=ATTLOG', upload);
    assert.equal(first.body, 'OK: 3');
    const tab = gym.state.tabs.get('Attendance Dec-2026');
    assert.equal(tab.length, 4); // header + 3
    assert.deepEqual(tab[1], ['2026-12-15', '06:30:01', 'GYM-001', 'Member 1', '1', 'Front door', 'Fingerprint']);
    assert.deepEqual(tab[2].slice(2, 4), ['GYM-042', 'Member 42']);
    assert.deepEqual(tab[3].slice(2, 5), ['', '', '77']); // unknown User ID is still kept

    // the machine didn't hear "OK" and sends them again, plus a new one
    const again = await machine('cdata', 'POST', 'CEXA12345678', '&table=ATTLOG', `${upload}1\t2026-12-15 18:00:00\t0\t1\n`);
    assert.equal(again.body, 'OK: 4');
    assert.equal(gym.state.tabs.get('Attendance Dec-2026').length, 5);

    // other tables are accepted and ignored
    assert.equal((await machine('cdata', 'POST', 'CEXA12345678', '&table=OPERLOG', 'x')).body, 'OK');
    // the Members tab and Monthly tabs are untouched
    assert.equal(gym.state.tabs.get('Members').length, 3);
  });
});

test('a failure while saving is not answered OK, so the machine sends the entries again', async () => {
  await withGym(async ({ cookie }) => {
    await call('POST', '/api/door', { cookie, body: { serial: 'CEXA12345678' } });
    hooks.storeFor = async () => { throw new Error('Google is down'); };
    const res = await machine('cdata', 'POST', 'CEXA12345678', '&table=ATTLOG', '1\t2026-12-15 06:30:01\t0\t1\n');
    assert.equal(res.statusCode, 500);
    assert.doesNotMatch(String(res.body), /^OK/);
  });
});

test('the attendance page data: a day, newest arrival first', async () => {
  await withGym(async ({ cookie }) => {
    await call('POST', '/api/door', { cookie, body: { serial: 'CEXA12345678' } });
    await machine('cdata', 'POST', 'CEXA12345678', '&table=ATTLOG',
      '1\t2026-12-15 06:30:01\t0\t1\n1\t2026-12-15 08:00:00\t0\t1\n42\t2026-12-14 20:00:00\t0\t1\n');
    const res = await call('GET', '/api/door?view=attendance&date=2026-12-15', { cookie });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.entries.length, 2);
    assert.equal(res.body.people.length, 1);
    assert.equal(res.body.people[0].scans, 2);
    assert.equal((await call('GET', '/api/door?view=attendance&date=2026-12-13', { cookie })).body.entries.length, 0);
    assert.equal((await call('GET', '/api/door?view=attendance&date=nope', { cookie })).statusCode, 400);
    assert.equal((await call('GET', '/api/door?view=attendance')).statusCode, 401);
  });
});

test('machines: one gym each, last seen saved, staff can look but not change', async () => {
  await withGym(async ({ server, cookie, send }) => {
    assert.equal((await call('POST', '/api/door', { cookie, body: { serial: '!!' } })).statusCode, 400);
    await call('POST', '/api/door', { cookie, body: { serial: 'CEXA12345678', name: 'Front door' } });
    // the same serial can't be claimed twice
    assert.equal((await call('POST', '/api/door', { cookie, body: { serial: 'cexa12345678' } })).statusCode, 409);
    // last seen is written when the machine calls
    await machine('cdata', 'GET', 'CEXA12345678');
    assert.match(server.state.tabs.get('Devices')[1][4], /^\d{4}-/);

    await send(signup, { acceptedTerms: true, username: 'desk', password: 'Front-Desk-Pw1!', email: 'desk@gmail.com' });
    server.state.tabs.get('Accounts')[2][3] = 'staff';
    const staff = (await send(login, { username: 'desk', password: 'Front-Desk-Pw1!' })).headers['set-cookie'].split(';')[0];
    assert.equal((await call('POST', '/api/door', { cookie: staff, body: { serial: 'CEXA99999999' } })).statusCode, 403);
    assert.equal((await call('DELETE', '/api/door?serial=CEXA12345678', { cookie: staff })).statusCode, 403);
    // staff see only their own gym's machines (they have none: machines belong to the account that registered them)
    assert.equal((await call('GET', '/api/door?view=devices', { cookie: staff })).body.devices.length, 0);
    assert.equal((await call('GET', '/api/door?view=devices', { cookie })).body.devices.length, 1);
  });
});

test('removing a machine stops it', async () => {
  await withGym(async ({ cookie }) => {
    await call('POST', '/api/door', { cookie, body: { serial: 'CEXA12345678' } });
    assert.equal((await call('DELETE', '/api/door?serial=NOPE00000000', { cookie })).statusCode, 404);
    assert.equal((await machine('cdata', 'GET', 'CEXA12345678')).statusCode, 200);
    const gone = await call('DELETE', '/api/door?serial=cexa12345678', { cookie });
    assert.deepEqual(gone.body.devices, []);
    assert.equal((await machine('cdata', 'GET', 'CEXA12345678')).statusCode, 403);
  });
});

test('only Android browsers are offered the Android app', () => {
  assert.equal(isAndroidBrowser('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36'), true);
  assert.equal(isAndroidBrowser('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36'), false);
  assert.equal(isAndroidBrowser('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 Safari/605.1.15'), false);
  assert.equal(isAndroidBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'), false);
  assert.equal(isAndroidBrowser(''), false);
});
