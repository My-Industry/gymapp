// The test SMS button: POST /api/send-sms. Google and httpSMS are both mocked, so nothing is really sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { HEADERS, memberToRow } from '../src/lib/backup/rows.js';
import { COOKIE_NAME, createToken, hashPassword } from '../api/_lib/auth.js';
import { smsNumber } from '../api/_lib/sms.js';
import remind from '../api/remind.js';
import connection from '../api/connection.js';
import { fillSms, unknownField } from '../src/lib/smsTemplate.js';
import { makeFakeGoogle } from './fakeGoogle.mjs';

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const config = { ok: true, email: 'bot@project.iam.gserviceaccount.com', key: privateKey, sheetId: 'i'.repeat(30) };
const member = {
  id: 'GYM-001', name: 'Ravi', phone: '919876510001', plan: 'Monthly', gymPackage: 'Basic Gym', fee: 500,
  startDate: '2026-11-03', expiryDate: '2026-12-03', whatsappConsent: true, dateOfBirth: '', weightKg: null,
  heightCm: null, email: '', inactive: false, inactiveSince: '', createdAt: '2026-08-01T10:00:00.000Z',
};

const ENV = {
  AUTH_SECRET: 's'.repeat(40), AUTH_USERS: `owner:${hashPassword('pw')}`, GOOGLE_SHEET_ID_server: '',
  GOOGLE_SERVICE_ACCOUNT_EMAIL: config.email, GOOGLE_PRIVATE_KEY: privateKey, GOOGLE_SHEET_ID: config.sheetId,
};

async function post({ body = { id: 'GYM-001' }, method = 'POST', url = '/api/send-sms', signedIn = true } = {}) {
  const res = { setHeader() {}, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
  const headers = signedIn ? { cookie: `${COOKIE_NAME}=${createToken('owner', ENV.AUTH_SECRET)}` } : {};
  await remind({ method, url, headers, body }, res);
  return res;
}

test('numbers become +91XXXXXXXXXX and invalid ones are rejected', () => {
  for (const input of ['9876543210', '+91 98765 43210', '919876543210', '098765-43210']) {
    assert.equal(smsNumber(input), '+919876543210', input);
  }
  for (const input of ['', null, '12345', '1234567890', '+1 415 555 0100']) {
    assert.equal(smsNumber(input), null, String(input));
  }
});

test('/api/send-sms', async (t) => {
  const saved = { ...process.env };
  const realFetch = globalThis.fetch;
  const google = makeFakeGoogle(config, { rows: [HEADERS, memberToRow(member)] });
  const sent = [];
  let reply = { ok: false, status: 401, json: async () => ({}) };
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith('https://api.httpsms.com/')) return google.fetchImpl(url, init);
    sent.push({ url: String(url), ...init });
    return reply;
  };
  Object.assign(process.env, ENV);
  delete process.env.HTTPSMS_API_KEY;
  delete process.env.HTTPSMS_FROM;
  t.after(() => {
    globalThis.fetch = realFetch;
    process.env = saved;
  });

  assert.equal((await post({ signedIn: false })).statusCode, 401);
  assert.equal((await post({ method: 'GET' })).statusCode, 405);

  const unset = await post();
  assert.equal(unset.statusCode, 503);
  assert.match(unset.body.error, /HTTPSMS_API_KEY, HTTPSMS_FROM/);
  assert.equal(sent.length, 0);

  process.env.HTTPSMS_API_KEY = 'test-key';
  process.env.HTTPSMS_FROM = '+919000000000';
  assert.equal((await post({ body: { id: 'GYM-999' } })).statusCode, 404);

  const refused = await post();
  assert.equal(refused.statusCode, 502);
  assert.match(refused.body.error, /API key/);

  reply = { ok: true, status: 200, json: async () => ({}) };
  // The browser's own number and text are ignored; a failed try doesn't count towards the one-a-minute limit.
  const ok = await post({ url: '/api/remind?sms=1', body: { id: 'GYM-001', to: '+919999999999', content: 'other' } });
  assert.deepEqual([ok.statusCode, ok.body], [200, { sent: true }]);
  const { url, method, headers, body } = sent.at(-1);
  assert.equal(url, 'https://api.httpsms.com/v1/messages/send');
  assert.equal(method, 'POST');
  assert.deepEqual(headers, { 'x-api-key': 'test-key', 'Content-Type': 'application/json', Accept: 'application/json' });
  assert.deepEqual(JSON.parse(body), { from: '+919000000000', to: '+919876510001', content: 'Hii' });

  assert.equal((await post()).statusCode, 429);
  assert.equal(sent.length, 2);

  // Settings: the saved message is the one that goes out, with the member's details filled in.
  const settings = async (method, body) => {
    const res = { setHeader() {}, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
    const headers = { cookie: `${COOKIE_NAME}=${createToken('owner', ENV.AUTH_SECRET)}` };
    await connection({ method, url: '/api/connection?sms=1', headers, body }, res);
    return res;
  };
  assert.deepEqual((await settings('GET')).body.templates, { expired: '', expiring: '', autoBefore: false, autoAfter: false, afterDays: 7 });
  assert.equal((await settings('POST', { expired: 'Hi {nmae}' })).statusCode, 400);
  assert.equal((await settings('POST', { expired: 'x'.repeat(301) })).statusCode, 400);
  const templates = { expired: 'Hi {name}, {gym} {id} ended {date}', expiring: 'Soon, {name}', autoBefore: false, autoAfter: false, afterDays: 7 };
  assert.deepEqual((await settings('POST', templates)).body.templates, templates);
  assert.deepEqual((await settings('POST', templates)).body.templates, templates); // saved again, same row
  assert.equal(google.state.tabs.get('SMS Templates').length, 2);

  google.state.tabs.get('Members')[1] = memberToRow({ ...member, id: 'GYM-002', phone: '919876510002', expiryDate: '2020-01-05' });
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 61_000 });
  assert.equal((await post({ body: { id: 'GYM-002' } })).statusCode, 200);
  assert.equal(JSON.parse(sent.at(-1).body).content, 'Hi Ravi, Owner GYM-002 ended 5 Jan 2020');

  // The daily run.
  const run = async ({ secret = 'cron-secret', query = '' } = {}) => {
    const res = { setHeader() {}, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
    await remind({ method: 'GET', url: `/api/remind?cron=1${query}`, headers: { authorization: `Bearer ${secret}` } }, res);
    return res;
  };
  t.mock.timers.setTime(Date.parse('2026-12-24T04:30:00Z'));
  assert.equal((await run()).statusCode, 401, 'no CRON_SECRET set: nobody can call it');
  process.env.CRON_SECRET = 'cron-secret';
  process.env.SMS_AUTO_GYM = 'someone-else';
  assert.equal((await run({ secret: 'wrong' })).statusCode, 401);
  process.env.SMS_AUTO_GYM = 'Owner';
  assert.equal((await settings('POST', { autoBefore: true })).statusCode, 400, 'never "Hii" automatically');

  const who = (n, expiryDate, extra = {}) => memberToRow({ ...member, id: `GYM-00${n}`, phone: `91987651000${n}`, expiryDate, ...extra });
  google.state.tabs.get('Members').splice(1, Infinity,
    who(1, '2026-12-25'), // tomorrow
    who(2, '2026-12-23'), // expired yesterday
    who(3, '2026-12-17'), // 7 days ago: last one
    who(4, '2026-12-16'), // 8 days ago: stopped
    who(5, '2026-12-24'), // today
    who(6, '2026-12-23', { inactive: true }),
  );
  assert.match((await run()).body.note, /off/);
  await settings('POST', { ...templates, autoBefore: true, autoAfter: true });

  const before = sent.length;
  const dry = await run({ query: '&dry=1' });
  assert.deepEqual(dry.body.due.map((d) => [d.id, d.kind]), [['GYM-001', 'expiring'], ['GYM-002', 'expired'], ['GYM-003', 'expired']]);
  assert.equal(sent.length, before);
  assert.deepEqual((await run()).body, { sent: 3, failed: 0, notTried: 0 });
  assert.equal(JSON.parse(sent[before].body).content, 'Soon, Ravi');
  assert.deepEqual((await run()).body, { sent: 0, failed: 0, notTried: 0 }, 'a second run the same day sends nothing');
  assert.equal(sent.length, before + 3);
});

test('templates fill in the member, and empty means "Hii"', () => {
  assert.equal(fillSms('', { member, gym: 'X' }), 'Hii');
  assert.equal(fillSms('{name} {name}', { member, gym: 'X' }), 'Ravi Ravi');
  assert.equal(unknownField('{name} {date}'), null);
  assert.equal(unknownField('{phone}'), '{phone}');
});
