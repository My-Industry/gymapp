import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ATTENDANCE_INTRO, CONNECT_STEPS, MACHINES, TIPS, isOnline, machineSettings,
} from '../lib/attendance.js';
import { formatClock } from '../lib/checkins.js';
import { todayISO } from '../lib/members.js';
import { isAndroidBrowser } from '../lib/mobileApp.js';
import { addDevice, loadAttendance, loadDevices, removeDevice } from '../lib/storage.js';

const APP_REASON = 'On an Android phone, adding or removing a door machine is done in the Gym Manager mobile app. Download it, sign in, and open Attendance.';

function MiniCards({ items }) {
  return (
    <div className="mini-grid">
      {items.map((c) => (
        <div className="mini-card" key={c.title}>
          <span className="mini-icon" aria-hidden>{c.icon}</span>
          <b>{c.title}</b>
          <p>{c.text}</p>
        </div>
      ))}
    </div>
  );
}

/** Who came on one day, from the door machine. */
function Entries({ onUnauthorized }) {
  const [date, setDate] = useState(() => todayISO());
  const [state, setState] = useState({ status: 'loading', data: null, error: '' });
  const unauthorized = useRef(onUnauthorized);
  unauthorized.current = onUnauthorized;

  const load = useCallback(async (day) => {
    setState((s) => ({ ...s, status: 'loading', error: '' }));
    try {
      setState({ status: 'ready', data: await loadAttendance(day), error: '' });
    } catch (err) {
      if (err.unauthorized) { unauthorized.current?.(); return; }
      setState({ status: 'error', data: null, error: err.message });
    }
  }, []);

  useEffect(() => { load(date); }, [date, load]);

  const people = state.data?.people || [];
  return (
    <section className="card">
      <div className="card-title">
        <h2>Entries</h2>
        <input type="date" value={date} max={todayISO()} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Day" />
        <button className="secondary small" onClick={() => load(date)} disabled={state.status === 'loading'}>Refresh</button>
      </div>
      {state.status === 'error' && <div className="alert error" role="alert">{state.error}</div>}
      {state.status === 'loading' && !state.data && <p className="muted small-text">Loading…</p>}
      {state.data && (
        <>
          <p className="muted small-text">
            {people.length === 0 ? 'Nobody scanned in on this day.' : `${people.length} ${people.length === 1 ? 'person' : 'people'} came in.`}
          </p>
          {people.length > 0 && (
            <ul className="door-list">
              {people.map((p) => (
                <li key={p.key}>
                  <span className="door-who">
                    <b>{p.name}</b>
                    <span className="muted small-text">{p.memberId || `User ID ${p.pin}`}</span>
                  </span>
                  <span className="door-time">
                    {formatClock(p.first)}
                    {p.scans > 1 && <span className="muted small-text"> · last {formatClock(p.last)} · {p.scans} scans</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

/**
 * The registered machine(s) and what to type into the machine. On a computer or an iPhone the machine is added
 * right here. On an Android phone, where we have an app, going ahead takes you to the download instead.
 */
function Machines({ devices, setDevices, error: loadError, isAdmin, onGetApp, onUnauthorized }) {
  const [form, setForm] = useState({ serial: '', name: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const android = isAndroidBrowser();

  const run = async (task) => {
    setBusy(true);
    setError('');
    try {
      setDevices((await task()).devices);
      return true;
    } catch (err) {
      if (err.unauthorized) onUnauthorized?.();
      else setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const toApp = () => onGetApp?.(APP_REASON);
  const submit = async (e) => {
    e.preventDefault();
    if (android) { toApp(); return; }
    if (await run(() => addDevice(form.serial, form.name))) setForm({ serial: '', name: '' });
  };
  const remove = (serial) => (android ? toApp() : run(() => removeDevice(serial)));

  const settings = machineSettings(window.location.origin);
  return (
    <section className="card">
      <h2>{devices.length ? 'Door machine' : 'Connect your Biometric Attendance Device'}</h2>
      {(error || loadError) && <div className="alert error" role="alert">{error || loadError}</div>}
      {devices.length === 0 && (
        <p className="muted small-text door-empty">
          No attendance device is connected yet. Once you connect one, the people who scan in at your door show up here.
        </p>
      )}
      {devices.length > 0 && (
        <ul className="door-list">
          {devices.map((d) => (
            <li key={d.serial}>
              <span className="door-who">
                <b>{d.name || 'Door machine'}</b>
                <span className="muted small-text mono">{d.serial}</span>
              </span>
              <span className="door-time">
                <span className={`chip ${isOnline(d.lastSeen) ? 'good' : ''}`}>
                  {isOnline(d.lastSeen) ? 'Connected' : d.lastSeen ? 'Not seen lately' : 'Waiting for the machine'}
                </span>
                {isAdmin && <button className="secondary small danger-btn" onClick={() => remove(d.serial)} disabled={busy}>Remove</button>}
              </span>
            </li>
          ))}
        </ul>
      )}

      {isAdmin && (
        <form className="form door-form" onSubmit={submit}>
          <label>
            Serial number
            <input
              type="text" value={form.serial} onChange={(e) => setForm({ ...form, serial: e.target.value })}
              placeholder="e.g. CEXA123456789" autoComplete="off" autoCapitalize="characters" spellCheck={false}
              required={!android}
            />
          </label>
          <label>
            Name (optional)
            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Front door" maxLength={40} />
          </label>
          <button className="primary" type="submit" disabled={busy || (!android && !form.serial.trim())}>{busy ? 'Saving…' : 'Add machine'}</button>
        </form>
      )}
      {!isAdmin && <p className="muted small-text">Only an admin can add or remove a machine.</p>}

      <h3 className="door-sub">Connect it</h3>
      <ol className="door-steps">
        {CONNECT_STEPS.map((s) => <li key={s}>{s}</li>)}
      </ol>
      <dl className="door-settings">
        <dt>Server address</dt><dd className="mono">{settings.address}</dd>
        <dt>Port</dt><dd className="mono">{settings.port}</dd>
        <dt>HTTPS</dt><dd>{settings.https ? 'On (if the machine has the option)' : 'Off'}</dd>
      </dl>
    </section>
  );
}

// Attendance (beta): entries from a ZKTeco / eSSL machine at the door, and how to connect one.
export default function AttendancePage({ isAdmin = false, onUnauthorized, onGetApp }) {
  const [devices, setDevices] = useState(null); // null while loading
  const [error, setError] = useState('');
  const unauthorized = useRef(onUnauthorized);
  unauthorized.current = onUnauthorized;

  useEffect(() => {
    let cancelled = false;
    loadDevices()
      .then((data) => { if (!cancelled) setDevices(data.devices); })
      .catch((err) => {
        if (cancelled) return;
        if (err.unauthorized) unauthorized.current?.();
        else { setError(err.message); setDevices([]); }
      });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="campaigns">
      <section className="card">
        <div className="card-title">
          <h2>{ATTENDANCE_INTRO.title}</h2>
          <span className="soon-badge beta-badge">{ATTENDANCE_INTRO.badge}</span>
        </div>
        <p className="campaign-lead">{ATTENDANCE_INTRO.lead}</p>
        <p className="muted small-text">{ATTENDANCE_INTRO.note}</p>
      </section>

      {devices === null && <p className="muted small-text">Loading…</p>}
      {devices?.length > 0 && <Entries onUnauthorized={onUnauthorized} />}
      {devices && <Machines devices={devices} setDevices={setDevices} error={error} isAdmin={isAdmin} onGetApp={onGetApp} onUnauthorized={onUnauthorized} />}

      <section className="card">
        <h2>Machines that work</h2>
        <div className="mini-grid">
          {MACHINES.map((m) => (
            <div className="mini-card" key={m.brand}>
              <div className="machine-head">
                <b>{m.brand}</b>
                <span className="chip">{m.status}</span>
              </div>
              <span className="mono machine-models">{m.models}</span>
              <p>{m.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Before you buy a machine</h2>
        <MiniCards items={TIPS} />
      </section>
    </div>
  );
}
