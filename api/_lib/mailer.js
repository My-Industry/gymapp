// Sends email through Gmail SMTP with an App Password (MAIL_USER, MAIL_APP_PASSWORD, MAIL_FROM).
// Files/folders starting with "_" inside /api are NOT exposed as endpoints.
import nodemailer from 'nodemailer';
import { gymNameFor, reminderEmail, staffInviteEmail, welcomeEmail } from './emailTemplates.js';

let testTransport = null; // tests only: stands in for Gmail
export function setMailTransportForTests(transport) { testTransport = transport; }

/** True when MAIL_USER and MAIL_APP_PASSWORD are set. */
export function mailConfigured(env = process.env) {
  return Boolean(testTransport || (env.MAIL_USER && env.MAIL_APP_PASSWORD));
}

let cached = null;
function getTransport(env = process.env) {
  if (testTransport) return testTransport;
  if (!mailConfigured(env)) return null;
  const key = `${env.MAIL_USER}|${env.MAIL_APP_PASSWORD}`;
  if (cached?.key !== key) {
    cached = {
      key,
      transport: nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        // Google shows the App Password in groups of four with spaces; the spaces aren't part of it.
        auth: { user: env.MAIL_USER, pass: String(env.MAIL_APP_PASSWORD).replace(/\s+/g, '') },
      }),
    };
  }
  return cached.transport;
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Sends one email. Returns { sent: boolean }. Throws if the mail server rejects it.
 * `fromName` replaces the sender's display name; the address stays the configured one.
 */
export async function sendMail({ to, subject, text, html, fromName }, env = process.env) {
  const transport = getTransport(env);
  if (!transport) return { sent: false };
  const configured = env.MAIL_FROM || env.MAIL_USER;
  const from = fromName
    ? { name: fromName, address: /<([^>]+)>/.exec(configured || '')?.[1] || configured }
    : configured;
  await transport.sendMail({ from, to, subject, text, html });
  return { sent: true };
}

/** Returns { sent: boolean }. */
export async function sendPasswordResetEmail({ to, username, link }) {
  // On your own machine (dev server only) also print the link, handy when mail isn't set up.
  // On a deployed site it is never logged, because anyone who can read the logs could take over the account.
  if (process.env.AUTH_ENV_FILE && link) {
    console.log(`[dev] Password reset link for ${username} <${to}>: ${link}`);
  }
  if (!link) return { sent: false };
  const name = escapeHtml(username);
  return sendMail({
    to,
    subject: 'Reset your password',
    text: `Hi ${username},\n\nSomeone asked to reset the password for your account. Open this link within 1 hour to choose a new one:\n\n${link}\n\nIf this wasn't you, ignore this email. Your password stays the same.`,
    html: `<p>Hi ${name},</p><p>Someone asked to reset the password for your account. Use the button below within 1 hour to choose a new one.</p><p><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none">Reset password</a></p><p>If this wasn't you, ignore this email. Your password stays the same.</p>`,
  });
}

/** "Choose your password" email for a new super admin. Returns { sent: boolean }; the link is never logged. */
export async function sendSuperAdminInviteEmail({ to, username, link, hours }) {
  if (!to || !link) return { sent: false };
  const name = escapeHtml(username);
  return sendMail({
    to,
    subject: 'You have been added as a Super Admin',
    text: `Hi ${username},\n\nYou have been added as a Super Admin of Gym Manager. Open this link within ${hours} hours to choose your password:\n\n${link}\n\nYour username is ${username}. If you weren't expecting this, ignore this email and nothing will happen.`,
    html: `<p>Hi ${name},</p><p>You have been added as a <b>Super Admin</b> of Gym Manager. Use the button below within ${hours} hours to choose your password.</p><p><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none">Choose my password</a></p><p>Your username is <b>${name}</b>. If you weren't expecting this, ignore this email and nothing will happen.</p>`,
  });
}

/** Welcome card sent after sign up. Returns { sent: boolean }; never needs to block the sign up. */
export async function sendWelcomeEmail({ to, username, appUrl }) {
  if (!to) return { sent: false };
  const { subject, text, html } = welcomeEmail({ username, appUrl });
  return sendMail({ to, subject, text, html });
}

/** Plan-expiry reminder to a member, signed with the gym's name. Returns { sent: boolean }. */
export async function sendReminderEmail({ username, member, daysLeft }) {
  const gymName = gymNameFor(username);
  const { subject, text, html } = reminderEmail({ gymName, member, daysLeft });
  return sendMail({ to: member.email, subject, text, html, fromName: gymName });
}

/** "Create your password" card for a new staff member, signed with the gym's name. The link is never logged. */
export async function sendStaffInviteEmail({ to, name, role, gym, username, link, hours }) {
  if (!to || !link) return { sent: false };
  const gymName = gymNameFor(gym);
  const { subject, text, html } = staffInviteEmail({ gymName, name, role, username, link, hours });
  return sendMail({ to, subject, text, html, fromName: gymName });
}

/** "Reset your password" email for a super admin who forgot it. Returns { sent: boolean }; the link is never logged. */
export async function sendSuperAdminResetEmail({ to, username, link, minutes }) {
  if (!to || !link) return { sent: false };
  const name = escapeHtml(username);
  return sendMail({
    to,
    subject: 'Reset your Super Admin password',
    text: `Hi ${username},\n\nSomeone asked to reset the Super Admin password for Gym Manager. Open this link within ${minutes} minutes to choose a new one:\n\n${link}\n\nYour username is ${username}. If this wasn't you, ignore this email and your password stays the same.`,
    html: `<p>Hi ${name},</p><p>Someone asked to reset the <b>Super Admin</b> password for Gym Manager. Use the button below within ${minutes} minutes to choose a new one.</p><p><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none">Reset password</a></p><p>Your username is <b>${name}</b>. If this wasn't you, ignore this email and your password stays the same.</p>`,
  });
}
