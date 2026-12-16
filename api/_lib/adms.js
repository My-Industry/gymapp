// The machine's side of the conversation (ZKTeco "ADMS" / push protocol). The machine calls us:
//   GET  /iclock/cdata?SN=..         hello: we answer with its settings
//   POST /iclock/cdata?SN=..&table=ATTLOG   a batch of entries, one per line:  UserID <tab> 2026-12-15 10:02:11 <tab> status <tab> verify ...
//   GET  /iclock/getrequest?SN=..    "anything for me to do?": we answer OK (nothing yet)
//   POST /iclock/devicecmd?SN=..     the result of something we asked it to do
// Every answer is plain text. An answer that is not "OK" makes the machine keep the entries and try again later.
//
// Files/folders starting with "_" inside /api are NOT exposed as endpoints by Vercel.

import { daysBetween, isValidISODate } from '../../src/lib/members.js';

export const MAX_LINES = 5000; // one request never saves more than this

/** The settings we give the machine when it says hello. */
export function handshakeText(serial) {
  return [
    `GET OPTION FROM: ${serial}`,
    'ATTLOGStamp=None',
    'OPERLOGStamp=None',
    'ATTPHOTOStamp=None',
    'ErrorDelay=60', // seconds before it retries after an error
    'Delay=30', // seconds between "anything for me?" calls
    'TransTimes=00:00;14:05',
    'TransInterval=1',
    'TransFlag=TransData AttLog',
    'Realtime=1', // send each entry as it happens
    'Encrypt=None',
    '',
  ].join('\n');
}

const TIME = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/;

/**
 * Reads the body of an ATTLOG upload.
 * Returns { entries: [{ pin, date, time, verify }], total } where `total` is how many lines were in it.
 * Lines that are not a valid entry, or older than `maxAgeDays` (a machine that has stored months of old
 * entries sends them all the first time), are skipped but still counted so the machine marks them as sent.
 */
export function parseAttlog(body, { today, maxAgeDays = 31 } = {}) {
  const lines = String(body ?? '').split(/\r?\n/).filter((l) => l.trim()).slice(0, MAX_LINES);
  const entries = [];
  for (const line of lines) {
    const [pin, stamp, , verify] = line.split('\t').map((c) => c.trim());
    const m = TIME.exec(stamp || '');
    if (!/^\d{1,9}$/.test(pin || '') || !m || !isValidISODate(m[1])) continue;
    if (today && daysBetween(m[1], today) > maxAgeDays) continue;
    entries.push({ pin: String(parseInt(pin, 10)), date: m[1], time: m[2], verify: verify ?? '' });
  }
  return { entries, total: lines.length };
}
