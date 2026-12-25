// Member photographs: their own "Photos" tab, one row per member.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { MAX_PHOTO_CHARS, cleanPhoto } from '../src/lib/photo.js';
import { memberToRow, HEADERS } from '../src/lib/backup/rows.js';
import { PHOTO_HEADERS } from '../api/_lib/sheets.js';
import { makeFakeGoogle } from './fakeGoogle.mjs';

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const config = { ok: true, email: 'bot@project.iam.gserviceaccount.com', key: privateKey, sheetId: 'a'.repeat(30) };
const member = (n) => ({
  id: `GYM-00000${n}`, name: `Member ${n}`, phone: `91987651000${n}`, plan: 'Monthly', gymPackage: 'Basic Gym', fee: 1500,
  startDate: '2026-01-15', expiryDate: '2026-02-15', createdAt: '2026-01-15',
});
const sheet = () => makeFakeGoogle(config, { rows: [HEADERS, memberToRow(member(1)), memberToRow(member(2))] });

test('only a JPG that fits in one cell is accepted', () => {
  assert.equal(cleanPhoto('data:image/jpeg;base64,/9j/abcd'), '/9j/abcd');
  assert.equal(cleanPhoto('iVBORw0KGgo='), ''); // a PNG
  assert.equal(cleanPhoto('/9j/<script>'), '');
  assert.equal(cleanPhoto(`/9j/${'A'.repeat(MAX_PHOTO_CHARS)}`), '');
});

test('the Photos tab is made on first use, and a new picture replaces the old one', async () => {
  const { store, state } = sheet();
  assert.equal(await store.getPhoto('GYM-000001'), '');
  await store.setPhoto('GYM-000001', '/9j/first');
  await store.setPhoto('GYM-000002', '/9j/other');
  await store.setPhoto('GYM-000001', '/9j/second');
  assert.equal(await store.getPhoto('GYM-000001'), '/9j/second');
  assert.equal(await store.getPhoto('GYM-000002'), '/9j/other');
  assert.deepEqual(state.tabs.get('Photos').map((r) => r[0]), [PHOTO_HEADERS[0], 'GYM-000001', 'GYM-000002']);
  assert.equal(state.rows[1].includes('/9j/second'), false, 'the Members tab is untouched');
});

test('deleting a member empties their photo and leaves the others', async () => {
  const { store } = sheet();
  await store.setPhoto('GYM-000001', '/9j/one');
  await store.setPhoto('GYM-000002', '/9j/two');
  const result = await store.remove('GYM-000001');
  assert.equal(result.warning, undefined);
  assert.equal(await store.getPhoto('GYM-000001'), '');
  assert.equal(await store.getPhoto('GYM-000002'), '/9j/two');
});

test('no photo is saved for a member who does not exist', async () => {
  const { store, state } = sheet();
  await assert.rejects(store.setPhoto('GYM-000009', '/9j/x'), { code: 'not-found-member' });
  assert.equal(state.tabs.has('Photos'), false);
});
