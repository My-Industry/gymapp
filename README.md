# Gym Manager — Member management

React (Vite) app for registering gym members. Runs entirely in the browser; no server needed.

## Features
- Registration form: name, phone, plan (Monthly / Quarterly / Half-yearly / Yearly), fee, start date
- Auto-generated member IDs: `GYM-001`, `GYM-002`, … `GYM-999`, then `GYM-1000` and on
- Phone numbers cleaned automatically (`098765 43210` → `+91 98765 43210`)
- Expiry calculated automatically with correct month-ends (31 Jan + 1 month = 28 Feb)
- Duplicate phone numbers blocked
- The Import from Excel page was removed in 1.0.0 (the import rules in `src/lib/members.js` are still there, with tests)
- WhatsApp consent checkbox
- Optional date of birth, weight (kg) and height (cm) per member; the app works out the BMI (WHO groups: Underweight, Normal, Overweight, Obese) and shows it on the member's detail card. They are stored in the last three columns of the `Members` sheet (Date of Birth, Weight (kg), Height (cm)). **Update weight & height** on the member card saves the new values into the current month's record (two extra columns at the end of each month tab), and the member's History page shows how they change month by month.
- Member list with search and Active / Expiring (≤7 days) / Expired / Inactive status
- **Inactive members:** when a student tells the owner they are leaving, open them and choose **Mark inactive** (web and mobile).
  The row and the ID stay in the `Members` sheet with `Status = Inactive` and `Inactive Since` (the last two columns), they
  drop out of the main list, Home numbers, reminders and new monthly tabs, and the current month's record is tagged **Left**.
  Nothing is deleted. To bring them back, open them under the **Inactive** filter and choose **Reactivate membership**: they pick a
  package and duration (the new plan starts today) and continue on the **same ID**; the month's record is tagged **Renewed**.
  If someone registers them again on the **Register a member** form, the app tallies the form against inactive members (same phone,
  or same name plus the same email or date of birth) and shows a popup, **Reactivate existing record?**, with the date they were
  deactivated. **Reactivate** puts the typed plan on the old ID (blank optional fields keep their old values); **Cancel** goes back to the form.

## Run locally
```bash
npm install
npm run dev      # http://localhost:5173
npm test         # tests for phone, date, ID, duplicate and import rules
```

## Super admin console (the application owner)
`/superadmin/login` is the owner's console: how many gyms there are, how many students each has, and **Register new gym**.
It is separate from gym accounts, and nobody can sign up for it. Make a super admin from your own machine:
```bash
npm run create-superadmin boss boss@example.com
```
(On PowerShell, npm drops `--flags`, so use the plain form above. For `--url` / `--resend`, run it with node:
`node --env-file=.env.local scripts/create-superadmin.mjs --username boss --email boss@example.com --resend`.)
This adds them to the **Super Admins** tab of the accounts sheet (created automatically) and emails a one-time link
(valid 48 hours) to `/superadmin/set-password`, where they choose their password. Needs `GOOGLE_SHEET_ID_server`,
`AUTH_SECRET` and the `MAIL_*` settings. The link points to `APP_URL`; when that isn't set it uses `http://localhost:5173` (works only on your own computer while `npm run dev` is running), so set `APP_URL` to your live address when inviting someone else.
- **Forgot the password?** On `/superadmin/login` click **Forgot password?**, type the email on file, and a one-hour link to
  `/superadmin/set-password` is emailed (one use; asking again replaces the earlier link; at most one email a minute). The page
  answers the same for any address, so it can't be used to find out who is a super admin. Needs the `MAIL_*` settings and `APP_URL`.
  (The command line still works too: run the node form above with `--resend`.)
- To remove a super admin, delete their row from the Super Admins tab; they are signed out within about 30 seconds.
- The script uses whatever sheet `.env.local` points to. To create one for the live site, use the live settings.

## Versions and release notes
The version number and the release notes live in code, in **`src/lib/version.js`**, and are edited by hand.
People see them in the app: click the profile icon, then the version (e.g. `v1.0.0`) at the bottom left of the card.

To ship a new version:
1. Change `VERSION` (patch `1.0.0 → 1.0.1` for fixes, minor `1.1.0` for new features, major `2.0.0` for big changes).
2. Add an entry at the **top** of `RELEASES` with that version, the date (`YYYY-MM-DD`), a short title and notes.
3. Run `npm test`. It fails if `VERSION` and the newest release don't match, or a release has no notes.

## Deploy to Vercel
1. Push this folder to a GitHub repo.
2. In Vercel: **Add New → Project**, import the repo.
3. Vercel detects Vite automatically (build `npm run build`, output `dist`). Click **Deploy**.

## Login
The app is behind a login. Passwords are checked on the server (`api/login.js`, a Vercel
serverless function), never in React. A correct login sets a signed, httpOnly cookie; the app
asks `/api/me` on load and shows the login screen when there is no valid cookie.

### Accounts in the "server" Google Sheet (recommended)
Set `GOOGLE_SHEET_ID_server` to a separate Google Sheet (not the members sheet) and share it with
the same service account (Editor). Then:

- **Create an account** on the login page saves **username, password hash and email** in that
  sheet's `Accounts` tab (created for you). It works straight away, locally and on Vercel. Only the
  hash is stored, never the password. Everyone who signs up is an admin. Staff are added by the manager from Profile (see below).
- **Forgot password?** asks for the account's email and creates a one-time link (valid 1 hour,
  stored hashed in a `Password Resets` tab). Sending the email isn't built yet: the one place to add
  it (nodemailer) is `api/_lib/mailer.js`. Until then, `npm run dev` prints the link in the terminal.
  Set `APP_URL` (your site's address, e.g. `https://gym.example.com`) so deployed links point to it.
- `AUTH_SECRET` is still needed (it signs the login cookie). `AUTH_USERS` still works too, and wins
  if the same username is in both places.
- **Staff:** the owner (or a Manager) opens the **profile menu → Staff → Add staff** (web, and **More → Staff** in the
  mobile app) and enters a person's **name, phone, email and role**. No password is typed: the server picks a username
  (`ravi.kumar`) and emails them a card, "*<gym>* wants to register you as a *<role>* here", with a button that opens
  `/?invite=<token>&gym=<gym>` where they create their own password (one use, valid 72 hours; **Resend** sends a fresh one,
  which also works as a password reset). If the email can't be sent, nobody is added. Staff are saved in a **`Staff`**
  tab of the **manager's own Google Sheet** (the connected one, or the default sheet when none is connected), never in the
  server sheet; only the password hash and the link's hash are stored. They sign in with **`username@gymname`**
  (e.g. `ravi.kumar@irongym`): the part after `@` tells the server whose sheet to check. Removing someone (or deleting
  their row) signs them out within about 30 seconds. Needs the `MAIL_*` settings and `APP_URL`.
  Roles (enforced on the server, see `api/_lib/staff.js`):
  | Role | Can do |
  |---|---|
  | **Manager** | Everything the owner can: members, records, attendance, notices, Settings, staff |
  | **Trainer** | See the member list: name, ID, active or not, and package |
  | **House Keeping** | See the member list (name, ID, active or not) and read the **Notices** |
  Managers post notices (**Notices** tab), saved in a **`Notices`** tab of the same sheet. A Manager can't remove or demote themselves.
  The endpoints live in `/api/connection?staff=1` and `?notices=1` (`api/_lib/staffApi.js`) because Vercel's free plan
  allows only 12 functions.
- Anyone who can open the sign-up page can create an account, and all accounts currently see the
  same members. Each gym getting its own data is the next step before offering this to other gyms.

### Connecting a gym's own Google Sheet (Profile -> Google Sheets -> Connect)
An admin opens **Profile**, clicks **Connect**, and fills in the service account email, its private key
and the link of their Google Sheet (shared with that service account as Editor). The server tests them
against Google first, then saves them in that person's row of the **Accounts** tab (columns
*Service Account Email*, *Private Key (encrypted)*, *Sheet Link*). The private key is encrypted
(AES-256-GCM) with `ENCRYPTION_KEY`, or `AUTH_SECRET` when that isn't set, so reading the accounts sheet
never reveals a key. If you change that secret, people just connect again.

Once connected, that person's members, monthly records and history are stored in **their** sheet.
Accounts that haven't connected one keep using the default sheet from `GOOGLE_SHEET_ID`.

### Creating accounts without the sheet (older way)
If `GOOGLE_SHEET_ID_server` is not set, accounts live in two environment variables, `AUTH_SECRET` and `AUTH_USERS`
(`owner:<hash>,frontdesk:<hash>`).

**Locally (easiest):** run `npm run dev`, open the app and click **Create an account**. It saves
the account (password hashed, never stored in plain text) into `.env.local` and you can sign in
straight away. It also creates `AUTH_SECRET` the first time. Only requests from your own machine
can write to the file.

**On Vercel:** the deployed site can't change its own environment variables, so the Sign up page
shows the `username:hash` line instead. Add it to `AUTH_USERS` under
**Project → Settings → Environment Variables** (separate users with a comma) and redeploy.
The same line works for accounts you made locally — copy it from `.env.local`. Also set
`AUTH_SECRET` on Vercel (any long random string; `npm run hash-password -- --secret` makes one).

Prefer the command line? `npm run hash-password` asks for a password (hidden) and prints the hash.

To remove or change a user, edit `AUTH_USERS` and redeploy (removing a user signs them out).
Sessions last 7 days. Limits of this older way: accounts only become active on Vercel after someone
adds them to `AUTH_USERS`, and there is no password reset.

### Admins
The first account (in `AUTH_USERS`, or the first one in the accounts sheet) is the **admin**; everyone else is **staff**. Only admins see the
**Settings** tab. To choose admins yourself, list them in `AUTH_ADMINS` (e.g. `owner,manager`).

## Backup setup (Google Sheets / OneDrive)
Admins open **Settings** and click **Connect Google** or **Connect Microsoft**. After that the app
copies all members to the sheet/file a moment after every add, import or delete. It is a **one-way
backup**: edits made in the sheet are not read back. The sign-in is saved in that admin's browser only.

Each service needs a free app registration once. These client ids are public (not secrets):

**Google Sheets**
1. [Google Cloud Console](https://console.cloud.google.com/) → create a project → **APIs & Services → Library** → enable **Google Sheets API**.
2. **OAuth consent screen** → External → add your own Google address under **Test users**.
3. **Credentials → Create credentials → OAuth client ID → Web application**. Under *Authorized JavaScript origins* add
   `http://localhost:5173` and your Vercel address (e.g. `https://your-app.vercel.app`).
4. Copy the client id into `VITE_GOOGLE_CLIENT_ID`.

While the consent screen is in *Testing* mode Google shows "this app isn't verified" — click **Advanced → Continue**.
That's expected for an app only you use.

**OneDrive (Excel)**
1. [Azure portal](https://portal.azure.com/) → **Microsoft Entra ID → App registrations → New registration**.
2. Supported account types: *Accounts in any organizational directory and personal Microsoft accounts*.
3. Redirect URI: platform **Single-page application**, value `http://localhost:5173`. After creating it, add your Vercel
   address under **Authentication** too.
4. Copy the **Application (client) ID** into `VITE_MICROSOFT_CLIENT_ID`. The default permissions (`User.Read`)
   are fine; the app asks for `Files.ReadWrite` when you connect.

Put both ids in `.env.local` (restart `npm run dev`) and in Vercel **Environment Variables**, then redeploy —
`VITE_` values are baked in when the site is built.

How it behaves:
- **Google** creates a new "Gym Manager Members" spreadsheet, or uses a sheet link you paste (its `Members` tab is
  replaced on every backup — the app asks first if that tab already exists). The sign-in lasts about an hour; after that
  the header shows **Reconnect backup** (one click). Changes made meanwhile are included in the next backup.
- **OneDrive** writes one `.xlsx` (default `Gym Manager/Members.xlsx`), replacing it each time. Microsoft renews the
  sign-in quietly, so reconnecting is rare.
- Disconnecting stops backups; it never deletes your sheet or file.

## Storing members in Google Sheets
Members live in a **private Google Sheet**. The browser never talks to Google: it calls `/api/members`
(which needs your login), and that server code reads and writes the sheet using a Google *service
account* (a robot user that can only see sheets you share with it). Nothing is stored in the browser,
so every device and browser sees the same list.

One-time setup (about 5 minutes, free):
1. [Google Cloud Console](https://console.cloud.google.com/) → create a project → **APIs & Services → Library**
   → enable **Google Sheets API**.
2. **IAM & Admin → Service Accounts → Create service account** (any name, skip the optional steps).
3. Open it → **Keys → Add key → Create new key → JSON**. A file downloads. Keep it private; never commit it.
4. Create a new Google Sheet, click **Share**, paste the service account's email (the `client_email` in the
   JSON file) and give it **Editor** access.
5. Put three values in `.env.local` (restart `npm run dev`) **and** in Vercel → Settings → Environment Variables,
   then redeploy:
   ```
   GOOGLE_SERVICE_ACCOUNT_EMAIL=<client_email from the JSON>
   GOOGLE_PRIVATE_KEY="<private_key from the JSON, in double quotes, keeping the \n parts>"
   GOOGLE_SHEET_ID=<the sheet's link, or the id between /d/ and /edit>
   ```
   These are secrets, so they must **not** start with `VITE_`.

The app creates a `Members` tab with the header row on first use. You can open the sheet and read or fix
rows by hand (keep the **Member ID** column filled in, and don't insert rows above the header); changes
show up next time the page loads. Deleting a member deletes its row.

If the browser still holds members from the old localStorage version, a banner offers to upload them
to the sheet once.

Good to know: Google Sheets is not a real database. It is fine for one gym with a few hundred
members and a couple of staff, but two people saving at the exact same moment can briefly collide, and
every save takes about a second. If you outgrow it, replace `src/lib/storage.js` and `api/members.js`.

## Project layout
```
src/lib/members.js        all business rules (IDs, phone, expiry, validation, import)
src/lib/storage.js        load/save members
src/lib/version.js        app version + release notes (edit by hand when you release)
src/components/MemberForm.jsx
src/components/MemberList.jsx
src/components/Login.jsx, SignUp.jsx
src/components/Settings.jsx   admin-only: connect Google / OneDrive backup
src/lib/auth.js           browser side: session check, login, logout
src/lib/backup/           rows, Google + Microsoft sign-in and API calls, engine
src/lib/useBackup.js      auto-backup after every change
api/                      login, me, logout (Vercel functions) + _lib/auth.js
scripts/hash-password.mjs makes password hashes / AUTH_SECRET
test/members.test.mjs
test/auth.test.mjs, signup.test.mjs, backup.test.mjs
```
