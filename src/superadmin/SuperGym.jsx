import { useCallback, useEffect, useState } from 'react';
import { SUPER_PATHS, fetchGym, removeGym, setGymAutoSms } from '../lib/superadmin.js';

const day = (iso) => {
  const d = new Date(iso);
  return iso && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
};

const Facts = ({ rows }) => (
  <dl className="sa-facts">
    {rows.map(([label, value]) => [<dt key={`${label}-t`}>{label}</dt>, <dd key={label}>{value}</dd>])}
  </dl>
);

// Everything about one gym, opened from the dashboard.
export default function SuperGym({ go, onSignedOut }) {
  const [name] = useState(() => new URLSearchParams(window.location.search).get('name') || '');
  const [gym, setGym] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    const result = await fetchGym(name);
    if (result.signedOut) return onSignedOut();
    if (result.error) setError(result.error);
    else setGym(result);
    return undefined;
  }, [name, onSignedOut]);

  useEffect(() => { load(); }, [load]);

  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const [removed, setRemoved] = useState(null);
  const confirmed = typed.trim().toLowerCase() === name.toLowerCase();

  const [saving, setSaving] = useState(false);
  const [autoError, setAutoError] = useState('');

  async function allowAuto(on) {
    setSaving(true);
    setAutoError('');
    const result = await setGymAutoSms(name, on);
    setSaving(false);
    if (result.signedOut) return onSignedOut();
    if (result.error) setAutoError(result.error);
    else setGym((g) => ({ ...g, autoAllowed: result.autoAllowed }));
    return undefined;
  }

  async function remove(e) {
    e.preventDefault();
    if (busy || !confirmed) return undefined;
    setBusy(true);
    setRemoveError('');
    const result = await removeGym(name, typed);
    setBusy(false);
    if (result.signedOut) return onSignedOut();
    if (result.error) setRemoveError(result.error);
    else setRemoved(result);
    return undefined;
  }

  if (removed) {
    return (
      <div className="card narrow">
        <div className="alert success" role="status"><b>{removed.username}</b> has been removed.</div>
        {removed.warning && <div className="alert error" role="alert">{removed.warning}</div>}
        <button type="button" className="primary" onClick={() => go(SUPER_PATHS.home)}>Back to dashboard</button>
      </div>
    );
  }

  const known = (value) => value ?? <span className="sa-bad">Can't read</span>;
  const onOff = (on) => (on ? 'On' : 'Off');

  return (
    <div className="home">
      <button type="button" className="link" onClick={() => go(SUPER_PATHS.home)}>← Back to dashboard</button>
      <div className="list-head">
        <h2>{name}</h2>
      </div>
      {error && <div className="alert error" role="alert">{error}</div>}
      {!gym && !error && <p className="muted">Loading…</p>}
      {gym && (
        <>
          {gym.errors.map((e) => <div key={e} className="alert error" role="alert">{e}</div>)}

          <section className="card">
            <h2>Gym</h2>
            <Facts rows={[
              ['Email', gym.email || '—'],
              ['Registered', day(gym.createdAt)],
              ['Google Sheet', gym.storage === 'own' ? 'Own sheet' : 'Default sheet (shared)'],
              ['Staff logins', known(gym.staff)],
            ]} />
          </section>

          <section className="card">
            <h2>Text messages (SMS)</h2>
            <Facts rows={[
              ['Sent in total', known(gym.sms?.total)],
              ['Sent this month', known(gym.sms?.thisMonth)],
              ['Last sent', gym.sms ? day(gym.sms.lastDate) : known(null)],
              ['Automatic, before expiry', gym.auto ? onOff(gym.auto.autoBefore) : known(null)],
              ['Automatic, after expiry', gym.auto ? onOff(gym.auto.autoAfter) : known(null)],
            ]} />
            {gym.autoAllowed !== null && (
              <label className="sa-allow">
                <input type="checkbox" checked={gym.autoAllowed} disabled={saving} onChange={(e) => allowAuto(e.target.checked)} />
                Allow this gym to send automatic SMS
              </label>
            )}
            <p className="muted small-text">
              Messages go from your phone and count against your SMS limit. The gym also has to turn them on in its Settings.
              {gym.storage === 'default' && ' This gym is on the shared default sheet, so its messages can reach students of other gyms on it.'}
            </p>
            {autoError && <div className="alert error" role="alert">{autoError}</div>}
          </section>

          <section className="card">
            <h2>Students</h2>
            <Facts rows={[
              ['Total', known(gym.members?.total)],
              ['Active', known(gym.members?.active)],
              ['Expiring within 7 days', known(gym.members?.expiring)],
              ['Expired', known(gym.members?.expired)],
              ['Inactive (left the gym)', known(gym.members?.inactive)],
            ]} />
            {gym.storage === 'default' && (
              <p className="muted small-text">This gym uses the server's default sheet, so these students are shared with every gym on it.</p>
            )}
          </section>

          <section className="card">
            <h2>Remove gym</h2>
            {gym.removable ? (
              <form className="form" onSubmit={remove}>
                <p className="muted">
                  The owner and staff of this gym will no longer be able to sign in, and its staff logins, notices and
                  door machines are deleted. The members' data stays in the Google Sheet. This can't be undone here.
                </p>
                <label>
                  Type {gym.username} to confirm
                  <input type="text" value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="none" autoComplete="off" autoCorrect="off" />
                </label>
                {removeError && <div className="alert error" role="alert">{removeError}</div>}
                <button type="submit" className="danger-btn" disabled={!confirmed || busy}>{busy ? 'Removing…' : 'Remove gym'}</button>
              </form>
            ) : (
              <p className="muted">This account is set up in <b>AUTH_USERS</b> on the server, so it can only be removed there.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
