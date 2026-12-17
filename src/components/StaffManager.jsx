import { useEffect, useRef, useState } from 'react';
import { addStaff, listStaff, removeStaff, updateStaff } from '../lib/storage.js';
import { STAFF_ROLES } from '../lib/roles.js';

const EMPTY = { name: '', phone: '', email: '', role: 'trainer' };

// The Staff page (Profile menu -> Staff; owner and Managers only). No password is typed here: the person gets an
// email with a card and a link to create their own. Staff are saved in a "Staff" tab of the gym's Google Sheet.
export default function StaffManager({ onUnauthorized }) {
  const [state, setState] = useState({ status: 'loading', gym: '', staff: [], error: '' });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const unauthorized = useRef(onUnauthorized);
  unauthorized.current = onUnauthorized;

  useEffect(() => {
    let cancelled = false;
    listStaff()
      .then((data) => { if (!cancelled) setState({ status: 'ready', gym: data.gym, staff: data.staff, error: '' }); })
      .catch((err) => {
        if (cancelled) return;
        if (err.unauthorized) { unauthorized.current?.(); return; }
        setState({ status: 'error', gym: '', staff: [], error: err.message });
      });
    return () => { cancelled = true; };
  }, []);

  async function run(task, done) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNote('');
    try {
      const data = await task();
      setState({ status: 'ready', gym: data.gym, staff: data.staff, error: '' });
      done?.();
    } catch (err) {
      if (err.unauthorized) unauthorized.current?.();
      else setError(err.message);
    }
    setBusy(false);
  }

  const set = (field) => (e) => { setForm((f) => ({ ...f, [field]: e.target.value })); setError(''); };

  const create = (e) => {
    e.preventDefault();
    run(() => addStaff(form), () => {
      setNote(`An email has been sent to ${form.email.trim().toLowerCase()} so they can create their password.`);
      setForm(EMPTY);
      setOpen(false);
    });
  };

  const resend = (s) => run(() => updateStaff(s.username, { resend: true }), () => setNote(`A new link was sent to ${s.email}.`));
  const changeRole = (s, role) => run(() => updateStaff(s.username, { role }), () => setNote(`${s.name} is now ${STAFF_ROLES.find((r) => r.key === role).label}.`));
  const remove = (s) => {
    if (!window.confirm(`Remove ${s.name}? They will be signed out and can no longer log in.`)) return;
    run(() => removeStaff(s.username));
  };

  return (
    <div className="card narrow">
      <div className="card-title">
        <h2>Staff</h2>
        {state.status === 'ready' && !open && (
          <button className="primary small" type="button" onClick={() => { setOpen(true); setNote(''); setError(''); }}>Add staff</button>
        )}
      </div>
      <p className="muted small-text">
        Enter their name, phone and email. They get an email to create their own password. Staff are saved in a <b>Staff</b> tab of your Google Sheet.
      </p>

      {state.status === 'loading' && <p className="muted">Checking…</p>}
      {state.status === 'error' && <div className="alert error" role="alert">{state.error}</div>}
      {error && <div className="alert error" role="alert">{error}</div>}
      {note && <div className="alert success" role="status">{note}</div>}

      {open && (
        <form className="form" onSubmit={create}>
          <label>
            Name
            <input type="text" value={form.name} onChange={set('name')} placeholder="Ravi Kumar" autoComplete="off" maxLength={60} autoFocus required />
          </label>
          <label>
            Phone number
            <input type="tel" value={form.phone} onChange={set('phone')} placeholder="98765 43210" autoComplete="off" required />
          </label>
          <label>
            Email address
            <input type="email" value={form.email} onChange={set('email')} placeholder="ravi@example.com" autoComplete="off" autoCapitalize="none" required />
            <span className="hint muted">The invitation goes here.</span>
          </label>
          <label>
            Role
            <select value={form.role} onChange={set('role')}>
              {STAFF_ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
            </select>
            <span className="hint muted">{STAFF_ROLES.find((r) => r.key === form.role).help}</span>
          </label>
          <div className="import-actions">
            <button className="primary" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send invitation'}</button>
            <button className="secondary" type="button" onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
          </div>
        </form>
      )}

      {state.status === 'ready' && state.staff.length === 0 && !open && <p className="muted small-text">No staff yet.</p>}

      {state.status === 'ready' && state.staff.length > 0 && (
        <ul className="staff-list">
          {state.staff.map((s) => (
            <li key={s.username}>
              <div>
                <b>{s.name}</b>{' '}
                <span className={s.status === 'active' ? 'badge active' : 'badge expiring'}>{s.status === 'active' ? 'Active' : 'Invited'}</span>
                <div className="muted small-text">{s.phone} · {s.email}</div>
                <div className="muted small-text">Signs in as <span className="mono">{s.login}</span></div>
              </div>
              <div className="staff-actions">
                <select value={s.role} onChange={(e) => changeRole(s, e.target.value)} disabled={busy} aria-label={`Role of ${s.name}`}>
                  {STAFF_ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                </select>
                <button className="link" type="button" onClick={() => resend(s)} disabled={busy}>
                  {s.status === 'active' ? 'Send password link' : 'Resend invitation'}
                </button>
                <button className="link danger" type="button" onClick={() => remove(s)} disabled={busy}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
