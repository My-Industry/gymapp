// The SMS messages and their settings. Shared by the server (which sends them), the website and the phone app.
// The wording is the WhatsApp reminder's (without stars and emoji); a gym only changes the values that go into it.
import { expiryWhen, formatDate, reminderMessage } from './members.js';

export const BEFORE_DAYS_MAX = 30;
export const AFTER_DAYS_MAX = 90;
export const GYM_NAME_MAX = 40;
export const APP_NAME_MAX = 80;

export const DEFAULT_SMS_SETTINGS = Object.freeze({
  autoBefore: false,
  beforeDays: 2,
  autoAfter: false,
  every: 1, // 1 = daily, 2 = every other day
  afterDays: 7, // stop this many days after expiry
  gymName: '', // '' = the gym's username
  appName: '', // optional last line
});

export const SMS_KINDS = [
  { key: 'expiring', label: 'Plan expiring soon' },
  { key: 'expired', label: 'Plan expired' },
];

/** The template as shown to the gym, placeholders and all. */
export function templateText(kind, settings) {
  const expired = kind === 'expired';
  const text = reminderMessage({
    name: '{{name}}', gym: '{{gym name}}', when: expired ? expiryWhen(-1) : '{{when}}', date: '{{date}}', expired,
  });
  return String(settings.appName || '').trim() ? `${text}\nGym app: {{gym app}}` : text;
}

/** The message for one member. `daysLeft` is days until expiry; `gym` is used when no gym name was typed. */
export function fillSms(kind, settings, { member, gym, daysLeft }) {
  const values = {
    name: member.name,
    'gym name': String(settings.gymName || '').trim() || gym,
    when: expiryWhen(daysLeft),
    date: formatDate(member.expiryDate),
    'gym app': String(settings.appName || '').trim(),
  };
  return templateText(kind, settings).replace(/\{\{(name|gym name|when|date|gym app)\}\}/g, (_, f) => String(values[f] ?? ''));
}

/** How many SMS the phone company counts this text as. */
export function smsParts(text) {
  const [single, multi] = /[^\x20-\x7e\n]/.test(text) ? [70, 67] : [160, 153];
  return text.length <= single ? 1 : Math.ceil(text.length / multi);
}

/** Checks what the browser or app sent. Returns { settings } or { error }. */
export function cleanSmsSettings(input) {
  const line = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
  const number = (v, fallback) => (v === undefined ? fallback : Number(v));
  const s = {
    autoBefore: input.autoBefore === true,
    beforeDays: number(input.beforeDays, DEFAULT_SMS_SETTINGS.beforeDays),
    autoAfter: input.autoAfter === true,
    every: number(input.every, DEFAULT_SMS_SETTINGS.every),
    afterDays: number(input.afterDays, DEFAULT_SMS_SETTINGS.afterDays),
    gymName: line(input.gymName),
    appName: line(input.appName),
  };
  const within = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
  if (!within(s.beforeDays, BEFORE_DAYS_MAX)) return { error: `Days before expiry must be between 1 and ${BEFORE_DAYS_MAX}.` };
  if (s.every !== 1 && s.every !== 2) return { error: 'Choose daily or every other day.' };
  if (!within(s.afterDays, AFTER_DAYS_MAX)) return { error: `Days after expiry must be between 1 and ${AFTER_DAYS_MAX}.` };
  if (s.gymName.length > GYM_NAME_MAX) return { error: `The gym name is longer than ${GYM_NAME_MAX} characters.` };
  if (s.appName.length > APP_NAME_MAX) return { error: `The gym app line is longer than ${APP_NAME_MAX} characters.` };
  return { settings: s };
}

/** The two lines shown on the Settings card. */
export function smsSummary(s) {
  const days = (n) => `${n} day${Number(n) === 1 ? '' : 's'}`;
  return [
    ['Before expiry', s.autoBefore ? `${days(s.beforeDays)} before` : 'Off'],
    ['After expiry', s.autoAfter ? `${s.every === 2 ? 'Every other day' : 'Daily'}, for ${days(s.afterDays)}` : 'Off'],
  ];
}

/** Which message goes to this member automatically today, or null. `daysLeft` is negative once expired. */
export function autoKind(daysLeft, { autoBefore, beforeDays, autoAfter, every, afterDays }) {
  if (autoBefore && daysLeft === beforeDays) return 'expiring';
  if (autoAfter && daysLeft < 0 && -daysLeft <= afterDays && (-daysLeft - 1) % every === 0) return 'expired';
  return null;
}

/** "1 text message sent", "21 text messages sent". */
export const smsSentLabel = (n) => `${n} text message${n === 1 ? '' : 's'} sent`;

/** The rows of the "Messages sent" card, from { auto, manual, total }. */
export const smsSentRows = ({ auto, manual, total }) => [['Automatic', auto], ['Manual', manual], ['Total', total]];
