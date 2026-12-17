// HTML + plain-text bodies for the emails the app sends. Files/folders starting with "_" inside /api
// are NOT exposed as endpoints. Email clients ignore most CSS, so this is table-based with inline styles.

import { formatDate, gymNameFor } from '../../src/lib/members.js';

export { gymNameFor };

export const APP_NAME = 'Gym Application';
export const COMPANY = 'My Industry';

const ACCENT = '#e8542c';
const ACCENT_DARK = '#c9431f';
const INK = '#1c1f24';
const MUTED = '#6b7280';
const PAGE_BG = '#f5f6f8';
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Only http(s) links go into an email button. */
const safeUrl = (u) => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '');

const FEATURES = [
  ['Members &amp; monthly records', 'Keep every member, their plan and monthly payments in one place.'],
  ['Attendance', 'Mark who came in today and see attendance at a glance.'],
  ['Campaigns', 'Reach your members with offers and reminders.'],
  ['Your data, your Google Sheet', 'Connect your own sheet from Profile and your records stay with you.'],
];

/** Shared card: header band, white body, footer. `body` is trusted, already-escaped HTML. */
function shell({
  preheader, body, brand = APP_NAME,
  note = `You received this email because an account was created on ${APP_NAME} with this address.`,
}) {
  const year = new Date().getFullYear();
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${escapeHtml(brand)}</title>
</head>
<body style="margin:0;padding:0;background:${PAGE_BG};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${PAGE_BG}" style="background:${PAGE_BG};">
  <tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e5e7eb;">
      <tr><td bgcolor="${ACCENT}" style="background:${ACCENT};padding:28px 32px;font-family:${FONT};">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td width="44" height="44" align="center" valign="middle" bgcolor="#ffffff" style="width:44px;height:44px;background:#ffffff;border-radius:10px;font-family:${FONT};font-size:22px;font-weight:800;color:${ACCENT};line-height:44px;">${escapeHtml(brand.charAt(0).toUpperCase())}</td>
          <td style="padding-left:14px;font-family:${FONT};">
            <div style="font-size:20px;font-weight:700;color:#ffffff;line-height:1.2;">${escapeHtml(brand)}</div>
            <div style="font-size:12px;color:#ffe4dc;letter-spacing:.4px;margin-top:2px;">Powered by ${escapeHtml(COMPANY)}</div>
          </td>
        </tr></table>
      </td></tr>
      <tr><td style="padding:36px 32px 12px;font-family:${FONT};color:${INK};font-size:15px;line-height:1.6;">
        ${body}
      </td></tr>
      <tr><td style="padding:0 32px;"><div style="border-top:1px solid #eceef1;height:1px;line-height:1px;font-size:1px;">&nbsp;</div></td></tr>
      <tr><td align="center" style="padding:22px 32px 30px;font-family:${FONT};font-size:12px;line-height:1.7;color:${MUTED};">
        <div style="font-weight:600;color:${INK};">${escapeHtml(brand)}</div>
        <div>Powered by ${escapeHtml(COMPANY)}</div>
        <div style="margin-top:6px;">&copy; ${year} ${escapeHtml(COMPANY)}. All rights reserved.</div>
      </td></tr>
    </table>
    <div style="max-width:600px;font-family:${FONT};font-size:11px;line-height:1.6;color:#9ca3af;padding:14px 12px 0;">
      ${escapeHtml(note)}
    </div>
  </td></tr>
</table>
</body>
</html>`;
}

/** Welcome email sent right after sign up. */
export function welcomeEmail({ username, appUrl }) {
  const name = escapeHtml(username);
  const url = safeUrl(appUrl);

  const features = FEATURES.map(([title, text]) => `
        <tr>
          <td width="28" valign="top" style="padding:10px 0;"><div style="width:22px;height:22px;border-radius:11px;background:#fdece6;color:${ACCENT};text-align:center;font-size:13px;font-weight:700;line-height:22px;">&#10003;</div></td>
          <td valign="top" style="padding:10px 0 10px 8px;font-family:${FONT};">
            <div style="font-size:14px;font-weight:600;color:${INK};">${title}</div>
            <div style="font-size:13px;color:${MUTED};">${text}</div>
          </td>
        </tr>`).join('');

  const button = url ? `
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 8px;"><tr>
          <td bgcolor="${ACCENT}" style="background:${ACCENT};border-radius:8px;"><a href="${escapeHtml(url)}" style="display:inline-block;padding:13px 28px;font-family:${FONT};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;border-bottom:2px solid ${ACCENT_DARK};">Open ${escapeHtml(APP_NAME)}</a></td>
        </tr></table>` : '';

  const body = `
        <h1 style="margin:0 0 6px;font-size:24px;line-height:1.3;color:${INK};">Welcome, ${name}!</h1>
        <p style="margin:0 0 18px;color:${MUTED};">Your account is ready.</p>
        <p style="margin:0 0 20px;">Thanks for joining <strong>${escapeHtml(APP_NAME)}</strong>. It's a simple way to run your gym: members, attendance and monthly records, all in one place.</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#fafafa;border:1px solid #eceef1;border-radius:10px;"><tr><td style="padding:10px 20px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${features}
          </table>
        </td></tr></table>
        ${button}
        <p style="margin:18px 0 24px;font-size:13px;color:${MUTED};">Your username is <strong style="color:${INK};">${name}</strong>. If you ever forget your password, use <em>Forgot password?</em> on the sign-in page.</p>`;

  const year = new Date().getFullYear();
  const text = [
    `Welcome, ${username}!`,
    '',
    `Thanks for joining ${APP_NAME}. Your account is ready.`,
    '',
    ...FEATURES.map(([t, d]) => `- ${t.replace(/&amp;/g, '&')}: ${d}`),
    '',
    url ? `Open the app: ${url}` : '',
    `Your username is ${username}. If you forget your password, use "Forgot password?" on the sign-in page.`,
    '',
    `${APP_NAME} - Powered by ${COMPANY}`,
    `(c) ${year} ${COMPANY}. All rights reserved.`,
  ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');

  return {
    subject: `Welcome to ${APP_NAME}`,
    text,
    html: shell({ preheader: `Your ${APP_NAME} account is ready.`, body }),
  };
}

/** Plan reminder sent to a member. `daysLeft` is 0 (today) to 7, or negative once the plan has expired. */
export function reminderEmail({ gymName, member, daysLeft }) {
  const expired = daysLeft < 0;
  const days = Math.abs(daysLeft);
  const count = `${days} day${days === 1 ? '' : 's'}`;
  let when = daysLeft === 0 ? 'today' : daysLeft === 1 ? 'tomorrow' : `in ${count}`;
  if (expired) when = days === 1 ? 'yesterday' : `${count} ago`;
  const verb = expired ? 'expired' : 'expires';
  let banner = daysLeft === 0 ? 'Expires today' : `${count} left`;
  if (expired) banner = 'Plan expired';
  const validity = `${expired ? 'Was valid' : 'Valid'} until`;
  const advice = expired
    ? 'Renew at the front desk to get back to training. If you have already renewed, you can ignore this reminder.'
    : 'Renew at the front desk to keep training without a break. If you have already renewed, you can ignore this reminder.';
  const expiry = formatDate(member.expiryDate);
  const details = [
    ['Member ID', member.id],
    ['Package', member.gymPackage],
    ['Duration', member.plan],
    ['Expiry date', expiry],
  ].filter(([, value]) => value);

  const rows = details.map(([label, value]) => `
          <tr>
            <td style="padding:7px 0;font-family:${FONT};font-size:13px;color:${MUTED};">${label}</td>
            <td align="right" style="padding:7px 0;font-family:${FONT};font-size:14px;font-weight:600;color:${INK};">${escapeHtml(value)}</td>
          </tr>`).join('');

  const body = `
        <h1 style="margin:0 0 6px;font-size:24px;line-height:1.3;color:${INK};">Hi ${escapeHtml(member.name)},</h1>
        <p style="margin:0 0 20px;">Your membership at <strong>${escapeHtml(gymName)}</strong> ${verb} <strong>${when}</strong>.</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#fdece6;border-radius:10px;margin-bottom:16px;"><tr>
          <td align="center" style="padding:18px 20px;font-family:${FONT};">
            <div style="font-size:30px;font-weight:800;color:${ACCENT_DARK};line-height:1.2;">${banner}</div>
            <div style="font-size:13px;color:${ACCENT_DARK};margin-top:2px;">${validity} ${escapeHtml(expiry)}</div>
          </td>
        </tr></table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#fafafa;border:1px solid #eceef1;border-radius:10px;"><tr><td style="padding:8px 20px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}
          </table>
        </td></tr></table>
        <p style="margin:20px 0 18px;">${advice}</p>
        <p style="margin:0 0 24px;">See you at the gym,<br><strong>${escapeHtml(gymName)}</strong></p>`;

  const text = [
    `Hi ${member.name},`,
    '',
    `Your membership at ${gymName} ${verb} ${when} (${expiry}).`,
    '',
    ...details.map(([label, value]) => `${label}: ${value}`),
    '',
    advice,
    '',
    'See you at the gym,',
    gymName,
  ].join('\n');

  return {
    subject: `Your ${gymName} membership ${verb} ${when}`,
    text,
    html: shell({
      brand: gymName,
      preheader: `Your plan ${expired ? 'was' : 'is'} valid until ${expiry}.`,
      note: `You received this email because you are a member of ${gymName}.`,
      body,
    }),
  };
}

/** "<gym> wants to register you as a <role>" with a button to create the password. `link` is the one-time link. */
export function staffInviteEmail({ gymName, name, role, username, link, hours }) {
  const url = safeUrl(link);
  const days = hours % 24 === 0 ? `${hours / 24} day${hours === 24 ? '' : 's'}` : `${hours} hours`;
  const button = url ? `
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 8px;"><tr>
          <td bgcolor="${ACCENT}" style="background:${ACCENT};border-radius:8px;"><a href="${escapeHtml(url)}" style="display:inline-block;padding:13px 28px;font-family:${FONT};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;border-bottom:2px solid ${ACCENT_DARK};">Click here to create your password</a></td>
        </tr></table>` : '';

  const body = `
        <h1 style="margin:0 0 6px;font-size:24px;line-height:1.3;color:${INK};">Hi ${escapeHtml(name)},</h1>
        <p style="margin:0 0 20px;"><strong>${escapeHtml(gymName)}</strong> wants to register you as a <strong>${escapeHtml(role)}</strong> here.</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#fdece6;border-radius:10px;margin-bottom:16px;"><tr>
          <td align="center" style="padding:16px 20px;font-family:${FONT};">
            <div style="font-size:12px;color:${ACCENT_DARK};text-transform:uppercase;letter-spacing:.6px;">Your role</div>
            <div style="font-size:26px;font-weight:800;color:${ACCENT_DARK};line-height:1.3;">${escapeHtml(role)}</div>
            <div style="font-size:13px;color:${ACCENT_DARK};margin-top:2px;">at ${escapeHtml(gymName)}</div>
          </td>
        </tr></table>
        ${button}
        <p style="margin:14px 0 0;font-size:13px;color:${MUTED};">This link works once and expires in ${days}. After you create your password, sign in with the username <strong style="color:${INK};">${escapeHtml(username)}@${escapeHtml(gymNameKey(gymName))}</strong>.</p>
        <p style="margin:12px 0 24px;font-size:13px;color:${MUTED};">If you weren't expecting this, ignore this email and nothing will happen.</p>`;

  const year = new Date().getFullYear();
  const login = `${username}@${gymNameKey(gymName)}`;
  const text = [
    `Hi ${name},`,
    '',
    `${gymName} wants to register you as a ${role} here.`,
    '',
    url ? `Click here to create your password: ${url}` : '',
    '',
    `The link works once and expires in ${days}. Afterwards sign in with the username ${login}.`,
    "If you weren't expecting this, ignore this email and nothing will happen.",
    '',
    `${APP_NAME} - Powered by ${COMPANY}`,
    `(c) ${year} ${COMPANY}. All rights reserved.`,
  ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');

  return {
    subject: `${gymName} wants to register you as a ${role}`,
    text,
    html: shell({
      brand: gymName,
      preheader: `${gymName} wants to register you as a ${role}. Create your password to get started.`,
      note: `You received this email because ${gymName} added this address as a staff member.`,
      body,
    }),
  };
}

// The gym's sign-in name is its lower-case username; gymNameFor() only capitalised it for display.
const gymNameKey = (gymName) => String(gymName ?? '').toLowerCase();
