// The owner's console: its own login and cookie, the gym overview, and registering a gym.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { createAccountStore, setAccountStoreForTests } from '../api/_lib/accounts.js';
import { COOKIE_NAME, createToken, hashPassword, verifyPassword, verifyToken } from '../api/_lib/auth.js';
import {
  INVITE_HOURS, InviteError, SUPER_COOKIE, clearResetThrottleForTests, requestSuperReset, createSuperToken, gymDetail, gymsOverview, removeGym, inviteSuperAdmin, readSuperConfig, verifySuperToken,
} from '../api/_lib/superadmin.js';
import { hashToken } from '../api/_lib/resetToken.js';
import { setMailTransportForTests } from '../api/_lib/mailer.js';
import { isSuperAdminPath, superPage } from '../src/lib/superadmin.js';
import superadmin from '../api/superadmin.js';
import me from '../api/me.js';
import { makeFakeGoogle } from './fakeGoogle.mjs';

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const config = { ok: true, email: 'bot@project.iam.gserviceaccount.com', key: privateKey, sheetId: 'b'.repeat(30) };
const SECRET = 'x'.repeat(40);
const OWNER_PASSWORD = 'Owner-Pass1!';

function mockRes() {
  const res = { headers: {}, statusCode: 200, body: undefined };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (b) => { res.body = b; return res; };
  return res;
}
const call = (method, { body, cookie, url = '/api/superadmin' } = {}) => {
  const res = mockRes();
  const req = { method, url, headers: cookie ? { cookie } : {}, socket: { remoteAddress: '203.0.113.9' }, body };
  return superadmin(req, res).then(() => res);
};
const cookieOf = (res) => /^([^=]+=[^;]*)/.exec(res.headers['set-cookie'])[1];

async function withOwner(fn) {
  const fake = makeFakeGoogle(config, { hasTab: false });
  const store = createAccountStore(config, fake.fetchImpl);
  setAccountStoreForTests(store);
  const saved = { ...process.env };
  Object.assign(process.env, {
    AUTH_SECRET: SECRET,
    AUTH_USERS: '',
    SUPERADMIN_USER: 'Boss',
    SUPERADMIN_PASSWORD_HASH: hashPassword(OWNER_PASSWORD),
    GOOGLE_SERVICE_ACCOUNT_EMAIL: config.email,
    GOOGLE_PRIVATE_KEY: privateKey,
    GOOGLE_SHEET_ID_server: config.sheetId,
  });
  try {
    await fn({ fake, store });
  } finally {
    setAccountStoreForTests(undefined);
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  }
}
const signIn = async () => cookieOf(await call('POST', { body: { action: 'login', username: 'boss', password: OWNER_PASSWORD } }));

test('console addresses ignore capital letters', () => {
  assert.equal(isSuperAdminPath('/superadmin'), true);
  assert.equal(isSuperAdminPath('/Superadmin/Login'), true);
  assert.equal(isSuperAdminPath('/superAdmin/'), true);
  assert.equal(isSuperAdminPath('/superadmins'), false);
  assert.equal(isSuperAdminPath('/'), false);
  assert.equal(superPage('/Superadmin/Login'), 'login');
  assert.equal(superPage('/superAdmin/register/'), 'register');
  assert.equal(superPage('/Superadmin/Set-Password'), 'set-password');
  assert.equal(superPage('/Superadmin/Forgot-Password'), 'forgot');
  assert.equal(superPage('/superadmin'), 'home');
  assert.equal(superPage('/superadmin/anything'), 'home');
});

test('owner tokens and gym tokens cannot be swapped', () => {
  const owner = createSuperToken('boss', SECRET);
  assert.equal(verifySuperToken(owner, SECRET), 'boss');
  assert.equal(verifyToken(owner, SECRET), null); // not a gym session
  assert.equal(verifySuperToken(createToken('boss', SECRET), SECRET), null); // a gym session is not the owner
  assert.equal(verifySuperToken(owner, 'y'.repeat(40)), null);
  assert.equal(verifySuperToken(owner, SECRET, Date.now() + 13 * 3600 * 1000), null); // expired after 12 hours
  assert.equal(verifySuperToken(`${owner}x`, SECRET), null);
});

test('the console needs its own settings', async () => {
  await withOwner(async () => {
    assert.equal(readSuperConfig({ AUTH_SECRET: 'short' }).ok, false);
    delete process.env.SUPERADMIN_USER;
    setAccountStoreForTests(null); // no accounts sheet and no environment login: nobody can be signed in
    const res = await call('POST', { body: { action: 'login', username: 'boss', password: OWNER_PASSWORD } });
    assert.equal(res.statusCode, 503);
    assert.equal(res.headers['set-cookie'], undefined);
  });
});

test('the owner signs in with the right password only, and gets an httpOnly strict cookie', async () => {
  await withOwner(async () => {
    const bad = await call('POST', { body: { action: 'login', username: 'boss', password: 'Wrong-Pass1!' } });
    assert.equal(bad.statusCode, 401);
    assert.equal(bad.headers['set-cookie'], undefined);
    const wrongUser = await call('POST', { body: { action: 'login', username: 'someone', password: OWNER_PASSWORD } });
    assert.equal(wrongUser.statusCode, 401);

    const ok = await call('POST', { body: { action: 'login', username: ' BOSS ', password: OWNER_PASSWORD } });
    assert.equal(ok.statusCode, 200);
    assert.deepEqual(ok.body, { user: 'boss' });
    assert.match(ok.headers['set-cookie'], new RegExp(`^${SUPER_COOKIE}=.+HttpOnly; SameSite=Strict`));

    const who = await call('GET', { cookie: cookieOf(ok) });
    assert.deepEqual(who.body, { user: 'boss' });

    const out = await call('POST', { body: { action: 'logout' } });
    assert.match(out.headers['set-cookie'], /Max-Age=0/);
  });
});

test('nothing works without the owner cookie, and a gym session is not enough', async () => {
  await withOwner(async ({ store }) => {
    await store.add({ username: 'ironhouse', hash: hashPassword('Gym-Pass1!'), email: 'a@b.co', role: 'admin' });
    const gymCookie = `${COOKIE_NAME}=${createToken('ironhouse', SECRET)}`;

    for (const cookie of [undefined, gymCookie, `${SUPER_COOKIE}=garbage`]) {
      assert.equal((await call('GET', { cookie })).statusCode, 401);
      assert.equal((await call('GET', { cookie, url: '/api/superadmin?view=gyms' })).statusCode, 401);
      const reg = await call('POST', { cookie, body: { action: 'register', username: 'newgym', email: 'n@g.co', password: 'Gym-Pass1!' } });
      assert.equal(reg.statusCode, 401);
    }
    // The owner cookie is no gym session either.
    const ownerCookie = await signIn();
    const gymView = mockRes();
    await me({ method: 'GET', headers: { cookie: ownerCookie } }, gymView);
    assert.equal(gymView.statusCode, 401);
  });
});

test('registering a gym creates an admin account that can sign in', async () => {
  await withOwner(async ({ fake }) => {
    const cookie = await signIn();
    const res = await call('POST', { cookie, body: { action: 'register', username: 'Iron.House', email: 'Owner@IronHouse.com', password: 'Gym-Pass1!' } });
    assert.equal(res.statusCode, 201);
    assert.deepEqual(res.body, { user: 'iron.house', email: 'owner@ironhouse.com' });

    const [, row] = fake.state.tabs.get('Accounts');
    assert.equal(row[0], 'iron.house');
    assert.equal(row[3], 'admin');
    assert.ok(!JSON.stringify(row).includes('Gym-Pass1!'));
    assert.equal(verifyPassword('Gym-Pass1!', row[1]), true);

    const again = await call('POST', { cookie, body: { action: 'register', username: 'iron.house', email: 'other@x.co', password: 'Gym-Pass1!' } });
    assert.equal(again.statusCode, 409);
    const sameMail = await call('POST', { cookie, body: { action: 'register', username: 'other', email: 'owner@ironhouse.com', password: 'Gym-Pass1!' } });
    assert.equal(sameMail.statusCode, 409);
  });
});

test('registering a gym checks the details', async () => {
  await withOwner(async () => {
    const cookie = await signIn();
    const reg = (body) => call('POST', { cookie, body: { action: 'register', ...body } });
    assert.equal((await reg({ username: 'a', email: 'a@b.co', password: 'Gym-Pass1!' })).statusCode, 400);
    assert.equal((await reg({ username: 'okgym', email: 'not-an-email', password: 'Gym-Pass1!' })).statusCode, 400);
    assert.equal((await reg({ username: 'okgym', email: 'a@b.co', password: 'weak' })).statusCode, 400);
    process.env.AUTH_USERS = `okgym:${hashPassword('Gym-Pass1!')}`;
    assert.equal((await reg({ username: 'OkGym', email: 'a@b.co', password: 'Gym-Pass1!' })).statusCode, 409);
  });
});

test('overview counts students per gym and reads the shared default sheet once', async () => {
  await withOwner(async ({ store }) => {
    const add = (username, role, extra = {}) => store.add({ username, hash: 'h', email: `${username}@x.co`, role, ...extra });
    await add('alpha', 'admin');
    await add('beta', 'admin');
    await add('gamma', 'admin');
    await add('alpha-desk', 'staff'); // staff are not gyms
    await store.setConnection('beta', { serviceEmail: 'b@p.iam.gserviceaccount.com', keyEnc: 'k', sheetLink: 'https://docs.google.com/spreadsheets/d/abc/edit' });
    await store.setConnection('gamma', { serviceEmail: 'g@p.iam.gserviceaccount.com', keyEnc: 'k', sheetLink: 'https://docs.google.com/spreadsheets/d/def/edit' });

    let defaultReads = 0;
    const members = (n) => Array.from({ length: n }, (_, i) => i);
    const result = await gymsOverview(process.env, store, {
      defaultStore: () => ({ list: async () => { defaultReads += 1; return members(10); } }),
      storeFor: async (user) => {
        if (user === 'gamma') throw new Error('Google said no');
        return { list: async () => members(3) };
      },
    });

    assert.deepEqual(result.gyms.map((g) => g.username).sort(), ['alpha', 'beta', 'gamma']);
    const by = Object.fromEntries(result.gyms.map((g) => [g.username, g]));
    assert.deepEqual([by.alpha.storage, by.alpha.members], ['default', 10]);
    assert.deepEqual([by.beta.storage, by.beta.members], ['own', 3]);
    assert.deepEqual([by.gamma.storage, by.gamma.members, by.gamma.error], ['own', null, 'Google said no']);
    assert.equal(defaultReads, 1);
    assert.deepEqual(result.totals, { gyms: 3, students: 13, ownSheets: 2, defaultSheet: 1 });
    assert.ok(!JSON.stringify(result).includes('"k"')); // never the encrypted key
  });
});

test('GET ?view=gyms returns the overview for the owner', async () => {
  await withOwner(async ({ store }) => {
    await store.add({ username: 'alpha', hash: 'h', email: 'a@x.co', role: 'admin' });
    const cookie = await signIn();
    const res = await call('GET', { cookie, url: '/api/superadmin?view=gyms' });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.totals.gyms, 1);
    assert.equal(res.body.gyms[0].username, 'alpha');
    assert.equal(res.body.gyms[0].members, null); // no default sheet in this test: reported, not thrown
  });
});

// ---- super admins made by `npm run create-superadmin` ----------------------

const BASE = 'https://gym.example.com';
const mailbox = () => {
  const sent = [];
  return { sent, send: async (m) => { sent.push(m); return { sent: true }; } };
};
const tokenIn = (link) => new URL(link).searchParams.get('token');
const invite = (store, mail, extra = {}) => inviteSuperAdmin({
  accounts: store, username: 'NewBoss', email: 'New.Boss@Example.com', baseUrl: BASE, send: mail.send, ...extra,
});
const setPassword = (token, password) => call('POST', { body: { action: 'set-password', token, password } });

test('the script adds a pending super admin and emails a one-time link (only its hash is stored)', async () => {
  await withOwner(async ({ fake, store }) => {
    const mail = mailbox();
    const result = await invite(store, mail);
    assert.deepEqual(result, { username: 'newboss', email: 'new.boss@example.com', created: true });

    assert.equal(mail.sent.length, 1);
    assert.equal(mail.sent[0].to, 'new.boss@example.com');
    assert.equal(mail.sent[0].hours, INVITE_HOURS);
    assert.match(mail.sent[0].link, new RegExp(`^${BASE}/superadmin/set-password\\?token=[\\w-]{40,}$`));

    const [header, row] = fake.state.tabs.get('Super Admins');
    assert.deepEqual(header, ['Username', 'Email', 'Password Hash', 'Created At', 'Invite Token Hash', 'Invite Expires At']);
    assert.equal(row[0], 'newboss');
    assert.equal(row[2] || '', ''); // no password yet
    assert.equal(row[4], hashToken(tokenIn(mail.sent[0].link)));
    assert.ok(!JSON.stringify(fake.state.tabs.get('Super Admins')).includes(tokenIn(mail.sent[0].link))); // never the token itself

    // Until they choose a password, the account cannot sign in.
    const early = await call('POST', { body: { action: 'login', username: 'newboss', password: 'Whatever1!' } });
    assert.equal(early.statusCode, 401);
  });
});

test('the emailed link lets them choose a password once, then they can sign in', async () => {
  await withOwner(async ({ fake, store }) => {
    const mail = mailbox();
    await invite(store, mail);
    const token = tokenIn(mail.sent[0].link);

    assert.equal((await setPassword(token, 'weak')).statusCode, 400);
    assert.equal((await setPassword('x'.repeat(30), 'Brand-New1!')).statusCode, 400); // not a real link

    assert.equal((await setPassword(token, 'Brand-New1!')).statusCode, 200);
    const row = fake.state.tabs.get('Super Admins')[1];
    assert.equal(verifyPassword('Brand-New1!', row[2]), true);
    assert.equal(row[4] || '', ''); // the link is used up
    assert.equal((await setPassword(token, 'Another-One1!')).statusCode, 400);

    const login = await call('POST', { body: { action: 'login', username: 'NewBoss', password: 'Brand-New1!' } });
    assert.equal(login.statusCode, 200);
    assert.deepEqual(login.body, { user: 'newboss' });
    // ...and the cookie opens the console.
    const gyms = await call('GET', { cookie: cookieOf(login), url: '/api/superadmin?view=gyms' });
    assert.equal(gyms.statusCode, 200);
    // A super admin is not a gym account.
    const asGym = await call('POST', { body: { action: 'login', username: 'newboss', password: 'wrong' } });
    assert.equal(asGym.statusCode, 401);
  });
});

test('an expired link does not work', async () => {
  await withOwner(async ({ store }) => {
    const mail = mailbox();
    await invite(store, mail, { now: Date.now() - (INVITE_HOURS + 1) * 3600 * 1000 });
    assert.equal((await setPassword(tokenIn(mail.sent[0].link), 'Brand-New1!')).statusCode, 400);
  });
});

test('running the script again: pending is re-sent, active needs --resend, mismatches are refused', async () => {
  await withOwner(async ({ store }) => {
    const mail = mailbox();
    await invite(store, mail);
    const again = await invite(store, mail); // still pending: just send a fresh link
    assert.equal(again.created, false);
    assert.equal(mail.sent.length, 2);
    assert.equal((await setPassword(tokenIn(mail.sent[0].link), 'Brand-New1!')).statusCode, 400); // the old link stopped working
    assert.equal((await setPassword(tokenIn(mail.sent[1].link), 'Brand-New1!')).statusCode, 200);

    await assert.rejects(invite(store, mail), (e) => e instanceof InviteError && /--resend/.test(e.message));
    assert.equal(mail.sent.length, 2);
    await invite(store, mail, { resend: true }); // e.g. forgot the password
    assert.equal(mail.sent.length, 3);

    await assert.rejects(invite(store, mail, { email: 'someone.else@example.com' }), /different super admin/);
    await assert.rejects(invite(store, mail, { username: 'another' }), /different super admin/);
  });
});

test('the script checks its input and withdraws the link when the email fails', async () => {
  await withOwner(async ({ store }) => {
    const mail = mailbox();
    await assert.rejects(invite(store, mail, { username: 'a b' }), /Username/);
    await assert.rejects(invite(store, mail, { email: 'nope' }), InviteError);
    await assert.rejects(invite(store, mail, { baseUrl: '' }), /APP_URL/);
    await assert.rejects(invite(null, mail), /accounts sheet/);
    assert.equal(mail.sent.length, 0);

    let link;
    await assert.rejects(
      invite(store, { send: async (m) => { link = m.link; throw new Error('mail server said no'); } }),
      /could not be sent: mail server said no/,
    );
    await assert.rejects(invite(store, { send: async () => ({ sent: false }) }), /Email is not set up/);
    assert.equal((await setPassword(tokenIn(link), 'Brand-New1!')).statusCode, 400); // withdrawn, so it can't be used
  });
});

// ---- forgot password --------------------------------------------------------

/** A super admin with a password, plus a fake mail server. */
async function withSuperAdmin(fn) {
  await withOwner(async ({ fake, store }) => {
    process.env.APP_URL = BASE;
    clearResetThrottleForTests();
    const sent = [];
    const mail = { fail: false };
    setMailTransportForTests({ sendMail: async (m) => { if (mail.fail) throw new Error('mail server said no'); sent.push(m); } });
    try {
      await store.addSuperAdmin({ username: 'newboss', email: 'new.boss@example.com' });
      await store.setSuperPassword('newboss', hashPassword('Old-Pass1!'));
      await fn({ fake, store, sent, mail });
    } finally {
      setMailTransportForTests(null);
    }
  });
}
const forgot = (email) => call('POST', { body: { action: 'forgot', email } });
const resetTokenIn = (m) => /token=([\w-]+)/.exec(m.text)[1];

test('forgot password: a super admin gets a one-hour link and can choose a new password with it, once', async () => {
  await withSuperAdmin(async ({ fake, sent }) => {
    const res = await forgot(' New.Boss@Example.com ');
    assert.equal(res.statusCode, 200);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, 'new.boss@example.com');
    assert.match(sent[0].text, /newboss/);
    assert.match(sent[0].text, new RegExp(`${BASE}/superadmin/set-password\\?token=`));
    const token = resetTokenIn(sent[0]);

    const row = fake.state.tabs.get('Super Admins')[1];
    assert.equal(row[4], hashToken(token)); // only the hash is stored
    assert.ok(Number(row[5]) - Date.now() <= 60 * 60_000 && Number(row[5]) > Date.now());
    assert.ok(!JSON.stringify(fake.state.tabs.get('Super Admins')).includes(token));

    assert.equal((await setPassword(token, 'Fresh-Pass2!')).statusCode, 200);
    assert.equal((await setPassword(token, 'Another-Pass3!')).statusCode, 400); // used up
    assert.equal((await call('POST', { body: { action: 'login', username: 'newboss', password: 'Old-Pass1!' } })).statusCode, 401);
    assert.equal((await call('POST', { body: { action: 'login', username: 'newboss', password: 'Fresh-Pass2!' } })).statusCode, 200);
  });
});

test('forgot password gives the same answer for an unknown email and sends nothing', async () => {
  await withSuperAdmin(async ({ sent }) => {
    const known = await forgot('new.boss@example.com');
    const unknown = await forgot('stranger@example.com');
    assert.equal(unknown.statusCode, 200);
    assert.deepEqual(unknown.body, known.body);
    assert.equal(sent.length, 1, 'only the real super admin got an email');
    assert.equal((await forgot('not an email')).statusCode, 400);
    assert.equal((await forgot('')).statusCode, 400);
  });
});

test('forgot password: a repeat within a minute is ignored; a newer link replaces the older one', async () => {
  await withSuperAdmin(async ({ store, sent }) => {
    const base = { accounts: store, email: 'new.boss@example.com', baseUrl: BASE, send: async (m) => { sent.push({ ...m, text: m.link }); return { sent: true }; } };
    const t0 = Date.now();
    assert.deepEqual(await requestSuperReset({ ...base, now: t0 }), { sent: true });
    assert.deepEqual(await requestSuperReset({ ...base, now: t0 + 10_000 }), { sent: false }); // too soon
    assert.deepEqual(await requestSuperReset({ ...base, now: t0 + 61_000 }), { sent: true });
    const [first, second] = sent.map((m) => new URL(m.link).searchParams.get('token'));
    assert.equal(await store.findSuperInvite(hashToken(first)), null, 'the earlier link no longer works');
    assert.equal((await store.findSuperInvite(hashToken(second))).username, 'newboss');
  });
});

test('forgot password: when the email cannot be sent the link is withdrawn and nothing is left behind', async () => {
  await withSuperAdmin(async ({ fake, mail }) => {
    mail.fail = true;
    const res = await forgot('new.boss@example.com');
    assert.equal(res.statusCode, 503);
    const row = fake.state.tabs.get('Super Admins')[1];
    assert.equal(row[4] || '', '');
    assert.equal(Number(row[5]) || 0, 0);
  });
});

test('forgot password is refused with a clear message when email is not set up', async () => {
  await withOwner(async () => {
    const res = await forgot('new.boss@example.com');
    assert.equal(res.statusCode, 503);
    assert.match(res.body.error, /Email isn't set up/);
  });
});

test('GET ?view=gym gives one gym as counts, with no personal details', async () => {
  await withOwner(async ({ store }) => {
    await store.add({ username: 'alpha', hash: 'h', email: 'a@x.co', role: 'admin' });
    const cookie = await signIn();
    const res = await call('GET', { cookie, url: '/api/superadmin?view=gym&name=Alpha' });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.username, 'alpha');
    assert.equal((await call('GET', { cookie, url: '/api/superadmin?view=gym&name=nobody' })).statusCode, 404);
    assert.equal((await call('GET', { url: '/api/superadmin?view=gym&name=alpha' })).statusCode, 401);

    const rows = [
      { name: 'Secret', inactive: true },
      { name: 'Secret', inactive: false, expiryDate: '2026-01-01' },
      { name: 'Secret', inactive: false, expiryDate: '2027-06-01' },
    ];
    const detail = await gymDetail(process.env, store, 'alpha', {
      today: '2026-12-28',
      storeFor: async () => ({ list: async () => rows }),
      staffStore: async () => ({
        countSms: async (gym, month) => ({ total: 7, thisMonth: month === '2026-12' ? 3 : 0, lastDate: '2026-12-27' }),
        getSmsSettings: async () => ({ autoBefore: true, autoAfter: false, gymName: 'x' }),
        listStaff: async () => [{ name: 'Secret' }, { name: 'Secret' }],
      }),
    });
    assert.deepEqual(detail.members, { total: 3, active: 1, expiring: 0, expired: 1, inactive: 1 });
    assert.deepEqual([detail.sms.total, detail.sms.thisMonth, detail.staff, detail.auto.autoBefore], [7, 3, 2, true]);
    assert.ok(!JSON.stringify(detail).includes('Secret'));

    const allow = (on, username = 'Alpha', as = cookie) => call('POST', { cookie: as, body: { action: 'auto-sms', username, on } });
    assert.equal(detail.autoAllowed, false);
    assert.equal((await allow(true, 'alpha', '')).statusCode, 401);
    assert.equal((await allow(true, 'nobody')).statusCode, 404);
    assert.deepEqual((await allow(true)).body, { username: 'alpha', autoAllowed: true });
    await allow(true);
    assert.deepEqual(await store.listAutoSmsGyms(), ['alpha']);
    await allow(false);
    assert.deepEqual(await store.listAutoSmsGyms(), []);
  });
});

test('the owner can remove a gym, after typing its name', async () => {
  await withOwner(async ({ store }) => {
    await store.add({ username: 'alpha', hash: 'h', email: 'a@x.co', role: 'admin' });
    await store.add({ username: 'beta', hash: 'h', email: 'b@x.co', role: 'admin' });
    await store.addDevice({ serial: 'SN1', username: 'alpha', name: 'door' });
    const cookie = await signIn();
    const remove = (body, as = cookie) => call('POST', { cookie: as, body: { action: 'remove', ...body } });

    assert.equal((await remove({ username: 'alpha', confirm: 'alpha' }, '')).statusCode, 401);
    assert.equal((await remove({ username: 'alpha', confirm: 'beta' })).statusCode, 400);
    assert.equal((await remove({ username: 'nobody', confirm: 'nobody' })).statusCode, 404);
    assert.equal((await store.list()).length, 2);

    const staffGone = [];
    const result = await removeGym(process.env, store, 'Alpha', {
      staffStore: async () => ({
        listStaff: async () => [{ username: 'ravi' }],
        removeStaff: async (gym, user) => staffGone.push(`${gym}/${user}`),
        listNotices: async () => [],
      }),
    });
    assert.deepEqual(result, { username: 'alpha', warning: '' });
    assert.deepEqual(staffGone, ['alpha/ravi']);
    assert.deepEqual((await store.list()).map((a) => a.username), ['beta']);
    assert.deepEqual(await store.listDevices(), []);
    assert.equal((await remove({ username: 'beta', confirm: 'beta' })).statusCode, 200);
    assert.deepEqual(await store.list(), []);
  });
});
