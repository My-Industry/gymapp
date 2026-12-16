// Text for the Attendance page (beta). Nothing here connects to a machine yet:
// the page only lists the fingerprint machines gyms commonly use, so owners can see what is planned.
// Each small card is { icon, title, text }.

export const ATTENDANCE_INTRO = {
  title: 'Attendance',
  badge: 'Beta',
  lead: 'See who came to the gym today, from the fingerprint or face machine at your door.',
  note: 'Early beta. ZKTeco and eSSL machines (like the MB160) can send their entries here. Add your machine below to start.',
};

// How attendance will work once a machine is connected.
export const HOW_IT_WORKS = [
  { icon: '🖐️', title: '1. Member scans a finger', text: 'The member places a finger on the machine when they walk in.' },
  { icon: '🔗', title: '2. Machine sends the entry', text: 'The machine’s entry is picked up by Gym Manager, with the member and the time.' },
  { icon: '📅', title: '3. Attendance is marked', text: 'The member shows as present for the day. No register, no manual marking.' },
  { icon: '🔔', title: '4. You see who is regular', text: 'Spot members who stopped coming, and remind them on WhatsApp.' },
];

// Fingerprint machines used in gyms. "models" are examples of well-known ranges, not a promise of support.
// status: 'Beta' = entries can be received (ZKTeco push protocol), 'Planned' = not connected yet.
export const MACHINES = [
  {
    brand: 'ZKTeco',
    models: 'K40, MB160, F18',
    text: 'The most common fingerprint attendance machines in Indian gyms. Many other brands are built on ZKTeco.',
    status: 'Beta',
  },
  {
    brand: 'eSSL',
    models: 'X990, K30 Pro, MB160',
    text: 'A popular Indian brand, easy to find and service. Sold in many local shops.',
    status: 'Beta',
  },
  {
    brand: 'Realtime',
    models: 'Fingerprint attendance terminals',
    text: 'Another Indian brand with simple, low-cost machines that suit a small gym.',
    status: 'Planned',
  },
  {
    brand: 'Hikvision',
    models: 'DS-K1T804 series',
    text: 'Fingerprint access terminals that can also open a door or turnstile. Good for larger gyms.',
    status: 'Planned',
  },
  {
    brand: 'Suprema',
    models: 'BioStation 2, BioEntry',
    text: 'Premium machines with fast scanning. Used in bigger, branded gyms and fitness chains.',
    status: 'Planned',
  },
  {
    brand: 'Matrix COSEC',
    models: 'Fingerprint door controllers',
    text: 'Indian-made machines for access control and attendance, often used with turnstiles.',
    status: 'Planned',
  },
];

// Short advice for owners who have not bought a machine yet.
export const TIPS = [
  { icon: '🛒', title: 'Not bought one yet?', text: 'Wait a little. We will tell you which machines work best with Gym Manager.' },
  { icon: '📶', title: 'Check the connection', text: 'Look for a machine with Wi-Fi or a network (LAN) port. USB-only machines are harder to connect.' },
  { icon: '🧼', title: 'Sweaty fingers', text: 'Gym members often have damp or rough fingers. Pick a machine that reads these well, and keep the sensor clean.' },
  { icon: '🔒', title: 'Fingerprints stay private', text: 'The machine keeps the fingerprints. Gym Manager only needs to know who came and when.' },
];

/** What to type into the machine (Menu > Comm. > Cloud Server Setting) for a server at `baseUrl`. */
export function machineSettings(baseUrl) {
  let url;
  try { url = new URL(baseUrl); } catch { return { address: '', port: '', https: true }; }
  const https = url.protocol === 'https:';
  return { address: url.hostname, port: url.port || (https ? '443' : '80'), https };
}

// Getting a machine connected, in the order you do it.
export const CONNECT_STEPS = [
  'Join the machine to your gym Wi-Fi (Menu > Comm. > Wireless), or plug in a network cable. Many machines only see 2.4 GHz Wi-Fi.',
  'Type the serial number printed on the machine (or shown under Menu > System Info > Device Info) and a name below, then press Add machine.',
  'On the machine, open Menu > Comm. > Cloud Server Setting (also called ADMS). Enter the server address and port shown below, and turn HTTPS on if the machine has that option.',
  'Add each member on the machine with their User ID set to the number in their member ID: GYM-007 is User ID 7.',
  'Scan a finger or face. The entry shows up here within a minute.',
];

/** True when the machine has called us recently (it polls every 30 seconds, and we note it every 5 minutes). */
export function isOnline(lastSeen, now = Date.now()) {
  const t = Date.parse(lastSeen || '');
  return Number.isFinite(t) && now - t < 15 * 60_000;
}
