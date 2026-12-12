// Makes a super admin (an owner of the whole application) and emails them a one-time link to choose a password.
//   npm run create-superadmin -- --username boss --email boss@example.com
//   npm run create-superadmin boss boss@example.com          (same thing; use this one in PowerShell)
//
// PowerShell note: npm swallows "--flags" typed after the script name in PowerShell, so the short form above
// is the safe one there. To use --url or --resend in PowerShell, run the script with node directly:
//   node --env-file=.env.local scripts/create-superadmin.mjs --username boss --email boss@example.com --resend
//
// Options:
//   --url https://gym.example.com   Where the link in the email points. Defaults to APP_URL, and when that is
//                                   not set, to http://localhost:5173 (your own machine, `npm run dev`).
//   --resend                        The person is already a super admin: send a new link (e.g. forgot password).
//
// It reads .env.local (the npm script passes it in), so it talks to the same accounts sheet and mail account
// as the app. To create a super admin on the LIVE site, run it with the live site's settings (Vercel -> Environment
// Variables, or `vercel env pull`) and APP_URL set to the live address.
import { parseArgs } from 'node:util';
import { getAccountStore } from '../api/_lib/accounts.js';
import { appBaseUrl } from '../api/_lib/resetToken.js';
import { INVITE_HOURS, InviteError, inviteSuperAdmin } from '../api/_lib/superadmin.js';

const USAGE = 'Usage: npm run create-superadmin <username> <email>\n   or: node --env-file=.env.local scripts/create-superadmin.mjs --username <name> --email <email> [--url <site address>] [--resend]';

let args;
try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      username: { type: 'string' }, email: { type: 'string' }, url: { type: 'string' }, resend: { type: 'boolean' },
    },
  });
  if (positionals.length > 2) throw new Error(`Unexpected extra argument '${positionals[2]}'.`);
  args = { ...values, username: values.username ?? positionals[0], email: values.email ?? positionals[1] };
} catch (err) {
  console.error(`${err.message}\n${USAGE}`);
  process.exit(1);
}
if (!args.username || !args.email) {
  console.error(USAGE);
  process.exit(1);
}

if (String(process.env.AUTH_SECRET || '').length < 32) {
  console.warn('Warning: AUTH_SECRET is not set (32+ characters). They can choose a password, but nobody can sign in until it is set.');
}

const DEFAULT_URL = 'http://localhost:5173';
const explicit = args.url || appBaseUrl(process.env);
const baseUrl = explicit || DEFAULT_URL;
if (!explicit) {
  console.warn(`APP_URL is not set, so the link will point to ${DEFAULT_URL} (it only opens on this computer while \`npm run dev\` runs).`);
  console.warn('For the live site, set APP_URL in .env.local (e.g. APP_URL=https://your-app.vercel.app) or pass --url.');
}

try {
  const result = await inviteSuperAdmin({
    accounts: getAccountStore(),
    username: args.username,
    email: args.email,
    baseUrl,
    resend: args.resend,
  });
  console.log(`${result.created ? 'Created super admin' : 'Sent a new link to'} "${result.username}".`);
  console.log(`An email with a link to choose a password was sent to ${result.email} (valid for ${INVITE_HOURS} hours).`);
  console.log(`The link opens ${baseUrl}/superadmin/set-password. They sign in at ${baseUrl}/superadmin/login afterwards.`);
} catch (err) {
  console.error(err instanceof InviteError ? err.message : `Failed: ${err.message}`);
  process.exit(1);
}
