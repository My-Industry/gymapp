// Entries from the door machine ("check-ins"). Pure logic, shared by the server, the website and the phone app.
//
// Each member is enrolled on the machine with a User ID (its "PIN") that is the NUMBER in their member ID:
// GYM-001 is User ID 1, GYM-042 is 42, GYM-1000 is 1000. That is how an entry finds its member.

import { monthOf, monthTitle } from './monthly.js';

export const ATTENDANCE_HEADERS = ['Date', 'Time', 'Member ID', 'Name', 'Machine User ID', 'Machine', 'How'];

/** "GYM-007" -> "7", or '' when it isn't a member ID. */
export function pinFromMemberId(id) {
  const m = /^GYM-(\d{1,9})$/.exec(String(id ?? '').trim());
  return m ? String(parseInt(m[1], 10)) : '';
}

/** The User ID to give a member on the machine: "GYM-007" -> "7". */
export const machineUserId = pinFromMemberId;

/** The member whose number matches a machine User ID, or null (an unknown User ID is not an error). */
export function findMemberByPin(members, pin) {
  const wanted = String(parseInt(String(pin ?? '').trim(), 10));
  if (wanted === 'NaN') return null;
  return members.find((m) => pinFromMemberId(m.id) === wanted) || null;
}

/** The sheet tab holding one month of entries: "Attendance Dec-2026". It never looks like a Monthly record tab. */
export function attendanceTitle(date) {
  return `Attendance ${monthTitle(monthOf(date))}`;
}

const HOW = { 0: 'Password', 1: 'Fingerprint', 2: 'Card', 15: 'Face' };
/** What the machine's "verify" number means, in words. */
export const howVerified = (code) => HOW[Number(code)] || 'Other';

/** A check-in as stored in the sheet: { date, time, memberId, name, pin, machine, how }. */
export function checkinToRow(c) {
  return [c.date, c.time, c.memberId || '', c.name || '', c.pin, c.machine || '', c.how || ''];
}

export function rowToCheckin(values) {
  const [date, time, memberId, name, pin, machine, how] = Array.from({ length: ATTENDANCE_HEADERS.length }, (_, i) => String(values?.[i] ?? '').trim());
  return date && time ? { date, time, memberId, name, pin, machine, how } : null;
}

/** The same punch can arrive twice (the machine resends when an answer is lost). */
export const checkinKey = (c) => `${c.pin}|${c.date} ${c.time}`;

/**
 * One day of entries as people: each person once, with their first and last time and how many times they scanned.
 * Newest arrival first. `entries` are check-ins of one day.
 */
export function peopleOn(entries) {
  const people = new Map();
  for (const e of entries) {
    const key = e.memberId || `pin:${e.pin}`;
    const p = people.get(key) || {
      key, memberId: e.memberId, name: e.name || `Unknown (User ID ${e.pin})`, pin: e.pin, first: e.time, last: e.time, scans: 0,
    };
    p.scans += 1;
    if (e.time < p.first) p.first = e.time;
    if (e.time > p.last) p.last = e.time;
    people.set(key, p);
  }
  return [...people.values()].sort((a, b) => b.first.localeCompare(a.first));
}

/** "14:05:09" -> "2:05 pm" */
export function formatClock(time) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(time ?? ''));
  if (!m) return String(time ?? '');
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'am' : 'pm'}`;
}

/** Serial numbers are printed on the machine: letters and digits only. Returns the clean upper-case form, or ''. */
export function normalizeSerial(value) {
  const s = String(value ?? '').trim().toUpperCase();
  return /^[A-Z0-9]{6,32}$/.test(s) ? s : '';
}

/** The date a number of days before/after an ISO date: shiftDay('2026-12-31', 1) is '2027-01-01'. */
export function shiftDay(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
