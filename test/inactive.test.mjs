// A student who tells the owner they are leaving is marked Inactive; they keep their ID and can continue on it later.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { HEADERS, memberToRow, rowToMember } from '../src/lib/backup/rows.js';
import { buildMonthRows, rowForReactivated, valuesToRow, TAGS } from '../src/lib/monthly.js';
import { dashboardStats } from '../src/lib/dashboard.js';
import { findReturningMember, reactivatedMember, isListedMember, matchesFilters, memberStatus, validateMember, STATUS_FILTERS } from '../src/lib/members.js';
import { cleanUpdate } from '../api/_lib/sheets.js';
import { makeFakeGoogle } from './fakeGoogle.mjs';

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const config = { ok: true, email: 'bot@project.iam.gserviceaccount.com', key: privateKey, sheetId: 'i'.repeat(30) };

const member = (n, extra = {}) => ({
  id: `GYM-${String(n).padStart(3, '0')}`, name: `Member ${n}`, phone: `9198765${String(10000 + n)}`,
  plan: 'Monthly', gymPackage: 'Basic Gym', fee: 500, startDate: '2026-11-03', expiryDate: '2026-12-03',
  whatsappConsent: true, dateOfBirth: '', weightKg: null, heightCm: null, email: '',
  inactive: false, inactiveSince: '', createdAt: '2026-08-01T10:00:00.000Z', ...extra,
});
const google = (members) => makeFakeGoogle(config, { rows: [HEADERS, ...members.map(memberToRow)], today: '2026-11-22' });
const monthRows = (state, title) => Object.fromEntries(state.month(title).slice(1).map(valuesToRow).map((r) => [r.id, r]));

test('Status and Inactive Since are saved in the Members sheet and read back; old rows are active', () => {
  const left = member(1, { inactive: true, inactiveSince: '2026-11-20' });
  const row = memberToRow(left);
  assert.deepEqual(row.slice(-2), ['Inactive', '2026-11-20']);
  assert.deepEqual(rowToMember(row), { ...left, createdAt: '2026-08-01' });
  assert.deepEqual(memberToRow(member(2)).slice(-2), ['Active', '']);
  const old = rowToMember(memberToRow(member(3)).slice(0, 14)); // a sheet from before the column existed
  assert.equal(old.inactive, false);
});

test('an inactive member has their own status, filter, and never counts as active or expired', () => {
  const m = member(1, { inactive: true, inactiveSince: '2026-11-20', expiryDate: '2026-08-01' });
  const status = memberStatus(m, '2026-11-22');
  assert.equal(status.key, 'inactive');
  assert.ok(isListedMember(m, '2026-11-22'), 'still listed, so they can be reactivated');
  assert.ok(STATUS_FILTERS.some((f) => f.key === 'inactive'));
  const f = (s) => ({ status: s, gymPackage: 'all', plan: 'all' });
  assert.ok(matchesFilters(m, 'inactive', f('inactive')));
  for (const s of ['all', 'active', 'expiring', 'expired']) assert.ok(!matchesFilters(m, 'inactive', f(s)), s);
  assert.ok(!matchesFilters(member(2), 'active', f('inactive')));
});

test('the Home numbers leave inactive members out', () => {
  const s = dashboardStats([member(1, { expiryDate: '2026-12-30' }), member(2, { inactive: true, expiryDate: '2026-12-02' })], '2026-12-01');
  assert.deepEqual(s.counts, { listed: 1, inactive: 1, active: 1, expiring: 0, expired: 0 });
  assert.deepEqual(s.attention, []);
  assert.deepEqual(s.byPackage, [{ label: 'Basic Gym', count: 1 }]);
});

test('registering again with an inactive member\'s phone points to Reactivate', () => {
  const gone = member(1, { inactive: true });
  const { errors } = validateMember({ name: 'Back Again', phone: gone.phone, plan: 'Monthly', fee: 500, startDate: '2026-11-22' }, [gone]);
  assert.match(errors[0], /GYM-001\), who is inactive.*Reactivate.*same ID/);
});

test('the server keeps the inactive flag when a member is saved', () => {
  const sent = { ...member(1), inactive: true, inactiveSince: '2026-11-20' };
  const { member: clean } = cleanUpdate(sent);
  assert.equal(clean.inactive, true);
  assert.equal(clean.inactiveSince, '2026-11-20');
  assert.equal(cleanUpdate({ ...member(1), inactive: 'yes' }).member.inactive, false, 'only a real true counts');
  const back = cleanUpdate({ ...member(1), inactive: false, inactiveSince: '2026-11-20' }).member;
  assert.equal(back.inactiveSince, '', 'no date once active again');
});

test('marking inactive keeps the row and ID, tags this month Left; reactivating renews on the same ID', async () => {
  const { store, state } = google([member(1), member(2)]);

  const left = await store.update(member(1, { inactive: true, inactiveSince: '2026-11-22' }));
  assert.equal(left.members.find((m) => m.id === 'GYM-001').inactive, true);
  assert.equal(state.rows.length, 3, 'nothing was deleted');
  let rows = monthRows(state, 'Nov-2026');
  assert.equal(rows['GYM-001'].tag, TAGS.LEFT);
  assert.equal(rows['GYM-001'].status, 'Left');
  assert.notEqual(rows['GYM-002'].tag, TAGS.LEFT);

  // fixing their phone while inactive changes no record
  await store.update(member(1, { inactive: true, inactiveSince: '2026-11-22', name: 'Member One' }));
  assert.equal(monthRows(state, 'Nov-2026')['GYM-001'].tag, TAGS.LEFT);

  const back = await store.update(member(1, { startDate: '2026-11-22', expiryDate: '2026-12-22', fee: 600 }));
  const again = back.members.find((m) => m.id === 'GYM-001');
  assert.equal(again.inactive, false);
  assert.equal(again.expiryDate, '2026-12-22');
  assert.equal(again.id, 'GYM-001', 'same ID');
  rows = monthRows(state, 'Nov-2026');
  assert.equal(rows['GYM-001'].tag, TAGS.RENEWED);
  assert.equal(rows['GYM-001'].status, 'Active');
  assert.equal(rows['GYM-001'].fee, 1100, 'what they paid earlier this month plus the new payment');
});

test('a new month does not list someone who left, even if their plan has not run out', () => {
  const dec = { year: 2026, month: 12 };
  const stayed = member(2);
  const gone = member(1, { inactive: true, inactiveSince: '2026-11-22', expiryDate: '2026-12-20' });
  const rows = buildMonthRows(dec, [gone, stayed], null);
  assert.deepEqual(rows.map((r) => r.id), ['GYM-002']);
  const leftRow = { id: 'GYM-001', tag: TAGS.LEFT, status: 'Left', expiryDate: '2026-12-20', fee: 0 };
  assert.deepEqual(buildMonthRows(dec, [gone], [leftRow]).map((r) => r.id), []);
});

test('rowForReactivated: renewed on the same ID, nothing for a plan that misses the month', () => {
  const nov = { year: 2026, month: 11 };
  const row = rowForReactivated(null, member(1, { startDate: '2026-11-10', expiryDate: '2026-12-10' }), nov);
  assert.equal(row.tag, TAGS.RENEWED);
  assert.equal(row.fee, 500);
  assert.equal(rowForReactivated(null, member(1, { startDate: '2027-01-10', expiryDate: '2027-02-10' }), nov), null);
});

test('a returning student is recognised by phone, or by name with email or date of birth, among inactive members only', () => {
  const gone = member(1, { name: 'Asha  Rao', email: 'asha@gmail.com', dateOfBirth: '1998-03-12', inactive: true, inactiveSince: '2026-10-01' });
  const active = member(2, { name: 'Ravi Kumar', email: 'ravi@gmail.com', dateOfBirth: '1990-01-01' });
  const all = [gone, active];
  const find = (input) => findReturningMember(all, input)?.id;

  assert.equal(find({ name: 'Someone', phone: '98765 10001' }), 'GYM-001', 'same phone');
  assert.equal(find({ name: 'asha rao', phone: '90000 00000', email: 'ASHA@gmail.com' }), 'GYM-001', 'name + email');
  assert.equal(find({ name: 'Asha Rao', phone: '90000 00000', dateOfBirth: '1998-03-12' }), 'GYM-001', 'name + date of birth');
  assert.equal(find({ name: 'Asha Rao', phone: '90000 00000', dateOfBirth: '12/03/1998' }), 'GYM-001', 'a typed date works too');
  assert.equal(find({ name: 'Asha Rao', phone: '90000 00000' }), undefined, 'a name alone is not enough');
  assert.equal(find({ name: 'Asha Rao', phone: '90000 00000', email: 'other@gmail.com', dateOfBirth: '2001-01-01' }), undefined);
  assert.equal(find({ name: 'Priya', phone: '90000 00000', email: 'asha@gmail.com' }), undefined, 'an email alone is not enough');
  assert.equal(find({ name: 'Ravi Kumar', phone: '98765 10002' }), undefined, 'an active member is a plain duplicate, not a return');

  const earlier = member(3, { name: 'Asha Rao', phone: '919000000009', inactive: true, inactiveSince: '2026-05-01', dateOfBirth: '1998-03-12' });
  assert.equal(findReturningMember([earlier, gone], { name: 'Asha Rao', phone: '90000 00001', dateOfBirth: '1998-03-12' }).id, 'GYM-001', 'the most recent leaver wins');
});

test('reactivating a returning student keeps their ID and history and does not wipe what the form left blank', () => {
  const gone = member(1, { dateOfBirth: '1998-03-12', weightKg: 70, heightCm: 172, email: 'asha@gmail.com', inactive: true, inactiveSince: '2026-10-01' });
  const { member: details } = validateMember({
    name: 'Asha Rao', phone: gone.phone, plan: 'Quarterly', gymPackage: 'Gym + Cardio', fee: 4000, startDate: '2026-12-21',
  }, []);
  const back = reactivatedMember(gone, details);
  assert.equal(back.id, 'GYM-001');
  assert.equal(back.createdAt, gone.createdAt);
  assert.equal(back.inactive, false);
  assert.equal(back.inactiveSince, '');
  assert.equal(back.plan, 'Quarterly');
  assert.equal(back.gymPackage, 'Gym + Cardio');
  assert.equal(back.startDate, '2026-12-21');
  assert.equal(back.expiryDate, '2027-03-21');
  assert.equal(back.dateOfBirth, '1998-03-12');
  assert.equal(back.weightKg, 70);
  assert.equal(back.email, 'asha@gmail.com');
});
