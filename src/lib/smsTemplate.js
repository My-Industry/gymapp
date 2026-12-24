// The SMS messages a gym can edit in Settings. Shared by the server (which sends them) and the preview.
import { formatDate } from './members.js';

export const SMS_DEFAULT = 'Hii';
export const SMS_MAX = 300;

/** How many days after expiry the daily message can go on for. */
export const AFTER_DAYS_DEFAULT = 7;
export const AFTER_DAYS_MAX = 90;

/** The two messages, and a ready-made text for each. */
export const SMS_KINDS = [
  {
    key: 'expired',
    label: 'Plan expired',
    sample: 'Hi {name}, your plan at {gym} expired on {date}. Please renew to continue. - {gym}',
  },
  {
    key: 'expiring',
    label: 'Plan expiring soon',
    sample: 'Hi {name}, your plan at {gym} expires on {date}. Please renew in time. - {gym}',
  },
];

export const SMS_FIELDS = ['name', 'gym', 'date', 'id'];

/** The first "{word}" in the text that isn't one of SMS_FIELDS, or null. */
export function unknownField(text) {
  return (String(text ?? '').match(/\{[^{}]*\}/g) || []).find((f) => !SMS_FIELDS.includes(f.slice(1, -1))) || null;
}

/** The text with the member's details filled in. An empty template means the default. */
export function fillSms(template, { member, gym }) {
  const values = { name: member.name, gym, date: formatDate(member.expiryDate), id: member.id };
  return (String(template ?? '').trim() || SMS_DEFAULT).replace(/\{(name|gym|date|id)\}/g, (_, f) => String(values[f] ?? ''));
}

/**
 * Which message goes to this member automatically today, or null. `daysLeft` is days until expiry (negative
 * once expired): "expiring" the day before, "expired" every day after for up to `afterDays` days.
 */
export function autoKind(daysLeft, { autoBefore, autoAfter, afterDays }) {
  if (autoBefore && daysLeft === 1) return 'expiring';
  if (autoAfter && daysLeft < 0 && -daysLeft <= afterDays) return 'expired';
  return null;
}
