// Pretends to be a ZKTeco / eSSL door machine, to try the server without the real one.
//   node scripts/fake-machine.mjs https://your-site.vercel.app CEXA12345678 1 42
// Arguments: server address, the machine's serial number (add it on the Attendance page first), then the User IDs
// that "scan in" now. Prints what the server answers, the same way the machine would see it.

const [base, serial, ...pins] = process.argv.slice(2);
if (!base || !serial) {
  console.error('Usage: node scripts/fake-machine.mjs <server address> <serial number> [User ID ...]');
  process.exit(1);
}
const root = base.replace(/\/+$/, '');

async function ask(path, init) {
  const res = await fetch(`${root}${path}`, init);
  const text = await res.text();
  console.log(`${init?.method || 'GET'} ${path} -> ${res.status}\n${text.trim().split('\n').map((l) => `   ${l}`).join('\n')}`);
  return res.ok;
}

const stamp = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

if (await ask(`/iclock/cdata?SN=${serial}&options=all&pushver=2.4.1`)) {
  if (pins.length) {
    const lines = pins.map((pin) => `${pin}\t${stamp()}\t0\t1\t0\t0\t0\t0\t0\t0`).join('\n') + '\n';
    await ask(`/iclock/cdata?SN=${serial}&table=ATTLOG&Stamp=9999`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: lines });
  }
  await ask(`/iclock/getrequest?SN=${serial}`);
}
