import test from 'node:test';
import assert from 'node:assert/strict';
import { gymNameFor, reminderEmail } from '../api/_lib/emailTemplates.js';
import { sendReminderEmail, setMailTransportForTests } from '../api/_lib/mailer.js';
import remind from '../api/remind.js';
import { shownTag } from '../src/lib/monthly.js';
import { whatsappReminderLink } from '../src/lib/members.js';

const member = {
  id: 'GYM-007', name: 'Ravi <b>', email: 'ravi@example.com', gymPackage: 'Basic Gym', plan: 'Monthly', expiryDate: '2026-12-08',
};

test('the reminder uses the manager username as the gym name and escapes member details', () => {
  const { subject, html, text } = reminderEmail({ gymName: gymNameFor('powerfit'), member, daysLeft: 5 });
  assert.equal(subject, 'Your Powerfit membership expires in 5 days');
  for (const body of [html, text]) {
    assert.match(body, /Powerfit/);
    assert.match(body, /8 Dec 2026/);
    assert.match(body, /GYM-007/);
  }
  assert.ok(!html.includes('Ravi <b>'));
  assert.ok(!html.includes('an account was created'));
  assert.match(reminderEmail({ gymName: 'X', member, daysLeft: 0 }).subject, /expires today$/);
  assert.match(reminderEmail({ gymName: 'X', member, daysLeft: 1 }).subject, /expires tomorrow$/);
});

test('an expired plan gets its own wording', () => {
  const { subject, html, text } = reminderEmail({ gymName: 'X', member, daysLeft: -3 });
  assert.equal(subject, 'Your X membership expired 3 days ago');
  assert.match(html, /Plan expired/);
  assert.match(html, /Was valid until/);
  for (const body of [html, text]) assert.ok(!/days? left|without a break|expires/.test(body));
  assert.match(reminderEmail({ gymName: 'X', member, daysLeft: -1 }).subject, /expired yesterday$/);
});

test('the reminder goes to the member, from the gym name', async () => {
  const sent = [];
  setMailTransportForTests({ sendMail: async (mail) => sent.push(mail) });
  const saved = process.env.MAIL_FROM;
  process.env.MAIL_FROM = 'Gym Application <app@example.com>';
  try {
    assert.deepEqual(await sendReminderEmail({ username: 'powerfit', member, daysLeft: 3 }), { sent: true });
    assert.equal(sent[0].to, 'ravi@example.com');
    assert.deepEqual(sent[0].from, { name: 'Powerfit', address: 'app@example.com' });
  } finally {
    setMailTransportForTests(null);
    if (saved === undefined) delete process.env.MAIL_FROM;
    else process.env.MAIL_FROM = saved;
  }
});

test('/api/remind refuses a request without a session', async () => {
  const res = { setHeader() {}, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
  await remind({ method: 'POST', headers: {}, body: { id: 'GYM-007' } }, res);
  assert.equal(res.statusCode, 401);
});

test('a monthly record shows Expired only once its plan has really run out', () => {
  const row = { tag: 'Existing', status: 'Expired', expiryDate: '2026-11-16' };
  assert.equal(shownTag(row, '2026-12-03'), 'Expired');
  assert.equal(shownTag({ ...row, expiryDate: '2026-12-22' }, '2026-12-03'), 'Existing'); // still running
  assert.equal(shownTag({ ...row, status: 'Active' }, '2026-12-03'), 'Existing'); // ran the whole month
  assert.equal(shownTag({ ...row, tag: 'Left' }, '2026-12-03'), 'Left');
});

test('the WhatsApp reminder has the message typed in', () => {
  const who = { name: 'Sachin', phone: '919876543210', expiryDate: '2026-11-16' };
  const message = (today) => new URL(whatsappReminderLink(who, 'Powerfit', today)).searchParams.get('text');
  assert.ok(whatsappReminderLink(who, 'Powerfit').startsWith('https://wa.me/919876543210?text='));
  assert.equal(message('2026-11-16'), [
    'Hi Sachin,',
    '',
    'Your membership at Powerfit *expires today* (16 Nov 2026). ⏰',
    '',
    'Renew today to keep your access active and stay on track with your fitness goals.',
    '',
    'Reply here if you have any questions. 🙌',
    '',
    'Regards Powerfit',
  ].join('\n'));
  assert.match(message('2026-11-15'), /\*expires tomorrow\*/);
  assert.match(message('2026-11-11'), /\*expires in 5 days\*/);
  assert.match(message('2026-12-12'), /\*has expired\* \(16 Nov 2026\)[\s\S]*get your access back/);
  assert.equal(whatsappReminderLink({ ...who, phone: '12' }, 'Powerfit'), null);
});
