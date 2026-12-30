// The app's version and release notes. The developer edits this file by hand; nothing here is automatic.
//
// To ship a new version:
//   1. Change VERSION below.
//   2. Add a new entry at the TOP of RELEASES with the same version number, the date, and short notes.
//   (npm test checks that the two match.)
//
// Version numbers are MAJOR.MINOR.PATCH:
//   PATCH  small fixes             1.0.0 -> 1.0.1
//   MINOR  new features            1.0.1 -> 1.1.0
//   MAJOR  big or breaking change  1.1.0 -> 2.0.0

export const VERSION = '2.4.1';

// Newest first. Shown when someone clicks the version number in the profile menu.
export const RELEASES = [
  {
    version: '2.4.1',
    date: '2026-12-30',
    title: 'Simpler screens for staff, and a new super admin console',
    notes: [
      'Trainers now see the member list only: name, ID, whether the plan is active, and the package. Fees, dates, phone numbers and photos are no longer shown to them.',
      'House Keeping can now see who is active, along with the notices from management.',
      'Super admins can sign in on the mobile app, open a gym’s details (including how many text messages it has sent) and remove a gym.',
      'The mobile app now tells you when a new version is ready.',
      'Fixed: in the mobile app, members and settings could fail to load.',
    ],
  },
  {
    version: '2.4.0',
    date: '2026-12-25',
    title: 'Member photos are now saved',
    notes: [
      'New: a member’s photo is now saved, and shows every time you open their card. Tap the photo circle to add or change it.',
      'In the mobile app, you can take a picture with the camera or choose one from your phone. Allow the camera when the app asks.',
      'The picture is cropped to a square and made smaller automatically, so you can use any photo.',
      'Photos are kept in your own Google Sheet, in a “Photos” tab. Please don’t edit that tab by hand.',
      'Trainers can see photos but cannot change them. Deleting a member also erases their photo.',
      'Pictures you picked before this update were not saved, so please add them again.',
      'In the mobile app, you need the latest version from “Get mobile app” to see these.',
    ],
  },
  {
    version: '2.3.1',
    date: '2026-12-25',
    title: 'A new member card, with editing right on the card',
    notes: [
      'New look for the member card. The plan, package and fee are at the top, with “Send reminder” and “Renew” close at hand. On a phone, the card has three tabs: Plan, Details and Body stats.',
      'New: add or change details without leaving the card. Tap “+ Add” next to an empty item, or the pencil to change the phone number, email address, date of birth and WhatsApp agreement, then “Save”. The registration date cannot be changed.',
      'The member’s age now shows next to the date of birth.',
      'New: change weight and height with the pencil on “Body stats”. Height can be typed in cm or in feet: switch to ft and type 5.9 (or 5\'9) for 5 ft 9 in. The BMI updates as you type.',
      'New: tap the photo circle to choose a picture of the member. For now the picture is only shown while the card is open. It is not saved.',
      'Fixed: on iPhone, the calendar for picking a date in the mobile app is now easy to read.',
      'In the mobile app, you need the latest version to see these.',
    ],
  },
  {
    version: '2.3.0',
    date: '2026-12-24',
    title: 'Text messages to members, sent automatically or with one click',
    notes: [
      'New: send text messages (SMS) automatically. Open Settings (in the mobile app: More, then Settings), and under “Text Message Configuration” choose “Configure”.',
      'Choose how many days before a plan expires to remind the member, and whether expired members get a message daily or every other day. Messages go out once a day at about 10 am (India time). Inactive members are left out, and nobody gets more than one automatic message a day.',
      'New: “Text message” is now a choice under “Reminder”, next to WhatsApp and Email, on the card of a member whose plan has expired or expires within 7 days.',
      'The text message uses the same wording as the WhatsApp reminder. You set your gym’s name and, if you like, a gym app line; the member’s name and expiry date are filled in for you.',
      'Messages are sent from an Android phone’s SIM using the httpSMS app, and your mobile plan’s SMS charges apply. It has to be set up on the server first, and automatic sending works for one gym.',
      'In the mobile app, you need the latest version from “Get mobile app” to see these.',
      'The website now uses the whole width of your screen.',
    ],
  },
  {
    version: '2.2.1',
    date: '2026-12-22',
    title: 'Staff accounts with roles, notices from management, and inactive members',
    notes: [
      'New: add your team. Open the account menu and choose “Staff” (in the mobile app: More, then Staff), enter their name, phone number, email and role, and they get an email with a button to create their own password. You never see or set their password.',
      'Three roles: Manager has full access, like the owner. Trainer can see members’ details only, and cannot change anything. House Keeping only sees the notices from management.',
      'Staff sign in with their username and your gym’s name, like ravi.kumar@irongym. The email tells them exactly what to type. You can change someone’s role, send them a new password link, or remove them at any time, and they are signed out right away.',
      'New: Notices. Owners and Managers post instructions for the team, and everyone on staff can read them. House Keeping sees only this page.',
      'Your staff list and notices are saved in your own Google Sheet, in the “Staff” and “Notices” tabs.',
      'New: a student who leaves the gym can be marked Inactive (open the member, then “Mark inactive”). They disappear from the main member list and the Home numbers, and you find them under the “Inactive” filter. Their ID and history are kept.',
      'When they come back, open them and choose “Reactivate membership”, pick the package and duration, and they continue on the same ID. In Monthly records they show as Left for the month they left, and Renewed when they return.',
      'If a student who left is registered again as a new member, the app recognises them (same phone number, or same name with the same email or date of birth) and asks “Reactivate existing record?”, showing the date they were deactivated, instead of creating a second ID.',
    ],
  },
  {
    version: '2.2.0',
    date: '2026-12-16',
    title: 'Door machine entries on the Attendance page, and a new look for the mobile app',
    notes: [
      'New (beta): the Attendance page shows who came in through your door machine each day, with the time of the first and last scan. It works with ZKTeco and eSSL fingerprint and face machines such as the MB160.',
      'To connect a machine, open Attendance (in the mobile app or on the website), type the serial number printed on the machine, and enter the server address shown there into the machine’s Cloud Server setting. Give each member on the machine a User ID equal to the number in their member ID (GYM-007 is User ID 7).',
      'You can also add or remove the machine on the website from a computer or an iPhone. On an Android phone’s browser, the Attendance page sends you to “Get mobile app” instead, because the app does this better.',
      'New in the mobile app: a new Gym Manager logo and an animated opening screen. Download the latest app from “Get mobile app” in the account menu to get them.',
    ],
  },
  {
    version: '2.1.3',
    date: '2026-12-15',
    title: 'Gym Manager for Android phones, and a fix for repeated rows in Monthly records',
    notes: [
      'New: Gym Manager is now an app for Android phones. Open the account menu and choose “Get mobile app” to download it, then sign in with the same username and password. Your members and monthly records are the same as on the website.',
      'On the phone you can see your gym’s overview, search and filter members, add and update them, send WhatsApp and email reminders, record weight and height, and look through Monthly records and each member’s history.',
      'The iPhone app is not available yet.',
      'Fixed: if a member showed up twice in a month of Monthly records, or a row had been left blank in your Google Sheet, an edit could land on the wrong line. Each member now shows once, and edits go to their own row.',
    ],
  },
  {
    version: '1.1.3',
    date: '2026-12-12',
    title: 'Home page, ready-written WhatsApp reminders and livelier loading',
    notes: [
      'New: a Home page opens first, showing active, expiring and expired members, who joined this month, who needs attention, and members by package and duration. Tap a count to see those members.',
      'New: WhatsApp reminders now open with the message already typed, including the member’s name, expiry date and your gym’s name. Just check it and press Send.',
      'New: a brick-figure lifter struggles through a biceps curl while members and monthly records load.',
      'Pages now fade in when you switch between them, and pop-ups open smoothly. If your device is set to reduce motion, the animations are turned off.',
    ],
  },
  {
    version: '1.0.3',
    date: '2026-12-03',
    title: 'Plan reminders and member cards from Monthly records',
    notes: [
      'New: click any row in Monthly records to open that member’s card. “Back to monthly records” takes you back to where you were. For a member you have deleted, the card shows the details saved for that month.',
      'New: a Reminder button on the card of a member whose plan has expired or expires within 7 days, with two choices: WhatsApp or Email.',
      'New: the reminder email shows the member’s plan details and expiry date, under your gym’s name (your username). It needs an email address saved for the member, and “Email sent successfully” appears once it has gone.',
      'Monthly records now show a red “Expired” tag once a member’s plan has run out, and the totals at the top count them.',
    ],
  },
  {
    version: '1.0.2',
    date: '2026-12-01',
    title: 'Easier member registration and member emails',
    notes: [
      'Fixed “Forgot password?”: the app no longer says an email was sent when it couldn’t send one, a failed attempt can be retried straight away, and asking again replaces the earlier link instead of adding another entry to the sheet.',
      'Adding a member now shows a “Member added” pop-up right where you are, instead of a message at the top of the page that you had to scroll up to see.',
      'The pop-up has two buttons: “Home” takes you to the Members list, and “Add new member” gives you a fresh, blank form.',
      'New: an optional Email box when adding or editing a member, so you can contact your members by email. The address is checked, saved in a new Email column of your Google Sheet (added automatically to existing sheets), shown on the member’s card as a link that opens your email app, and the Members search finds members by email.',
      'Height can now be entered in feet as well as centimetres. Switch between cm and ft next to the Height box and type 5.9 (or 5\'9) for 5 ft 9 in; the app shows the centimetres it saved. This works when adding and editing a member.',
    ],
  },
  {
    version: '1.0.1',
    date: '2026-11-23',
    title: 'Body measurements, safer sign-up and help',
    notes: [
      'New: date of birth, weight and height can be added for each member. The app works out the BMI and shows it, with the age, on the member’s detail card.',
      'New: “Update weight & height” on the member card saves the new values in the current month’s record. The member’s History page shows weight, height and BMI month by month, and how much they have changed.',
      'Sign up now asks you to accept the Terms and Conditions, which open on their own page.',
      'Stronger passwords: at least 8 characters with an uppercase letter, a lowercase letter and a special character. Four bars under the password box light up as each rule is met. The same rules apply when resetting a password.',
      'New: “Need help?” on the Google Sheets card opens a step-by-step guide, in plain words, to connect your sheet.',
      'New: an About us page, in English, Hindi, Marathi, Punjabi and Tamil, explaining My Industry and how your data stays in your own Google Sheet.',
      'Connecting a Google Sheet is now only in Settings (profile icon, then Settings). The separate Connect tab was removed.',
      'Everyone who signs up is now an admin of their own account.',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-11-23',
    title: 'First release',
    notes: [
      'Members: searchable list with filters (active, expiring, expired), click a row for details, upgrade or edit a plan, delete.',
      'Packages: Basic Gym and Gym + Cardio. The fee you enter sets how many months the plan lasts.',
      'Monthly records: a tab for every month is created automatically, with New, Existing, Renewed, Upgraded and Left tags. Each member has a History page.',
      'Expired members: a green WhatsApp button opens a chat to remind them. Members whose plan ended in an earlier month leave the Members list.',
      'Accounts: sign up with an email, sign in, and reset a forgotten password. Accounts are stored in a Google Sheet.',
      'Google Sheets: connect your own sheet from Settings to keep your members there.',
      'Works on phones and desktops.',
      'Removed: the Import from Excel page.',
    ],
  },
];
