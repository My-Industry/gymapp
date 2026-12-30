import { useCallback, useEffect, useState } from 'react';
import { SUPER_PATHS, fetchGyms } from '../lib/superadmin.js';

const joined = (iso) => {
  const d = new Date(iso);
  return iso && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
};

// The dashboard: how many gyms there are and how many students each one has.
export default function SuperHome({ go, onSignedOut }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const result = await fetchGyms();
    if (result.signedOut) return onSignedOut();
    if (result.error) setError(result.error);
    else setData(result);
    setLoading(false);
    return undefined;
  }, [onSignedOut]);

  useEffect(() => { load(); }, [load]);

  const totals = data?.totals;
  const open = (g) => go(`${SUPER_PATHS.gym}?name=${encodeURIComponent(g.username)}`);
  const count = (g) => (g.members === null ? <span className="sa-bad">Can't read</span> : <b>{g.members}</b>);
  const sharing = (data?.gyms || []).filter((g) => g.storage === 'default').length;

  return (
    <div className="home">
      <div className="list-head">
        <h2>Dashboard</h2>
        <div className="import-actions sa-actions">
          <button className="secondary" onClick={load} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
          <button className="primary" onClick={() => go(SUPER_PATHS.register)}>+ Register new gym</button>
        </div>
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}

      <div className="home-tiles sa-tiles">
        <div className="home-tile good"><b>{totals ? totals.gyms : '…'}</b><span>Gyms</span></div>
        <div className="home-tile"><b>{totals ? totals.students : '…'}</b><span>Students in total</span></div>
        <div className="home-tile warn"><b>{totals ? totals.defaultSheet : '…'}</b><span>Gyms without their own sheet</span></div>
      </div>

      <section className="card">
        <h2>Gyms</h2>
        {data && data.gyms.length === 0 && (
          <p className="muted">No gyms yet. Use <b>Register new gym</b> to add the first one.</p>
        )}
        {data && data.gyms.length > 0 && (
          <div className="table-wrap sa-table">
            <table>
              <thead>
                <tr><th>#</th><th>Gym</th><th>Email</th><th>Registered</th><th>Sheet</th><th className="num">Students</th></tr>
              </thead>
              <tbody>
                {data.gyms.map((g, i) => (
                  <tr key={g.username} className="sa-row" onClick={() => open(g)}>
                    <td className="muted">{i + 1}</td>
                    <td><button type="button" className="link"><b>{g.username}</b></button></td>
                    <td>{g.email || '—'}</td>
                    <td>{joined(g.createdAt)}</td>
                    <td>
                      <span className={`badge ${g.storage === 'own' ? 'active' : 'expiring'}`}>
                        {g.storage === 'own' ? 'Own sheet' : 'Default sheet'}
                      </span>
                    </td>
                    <td className="num" title={g.error || ''}>{count(g)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {/* The same list as cards, for phones (see .sa-cards in styles.css). */}
        {data && data.gyms.length > 0 && (
          <ul className="sa-cards">
            {data.gyms.map((g) => (
              <li key={g.username}>
                <button type="button" className="sa-card" onClick={() => open(g)}>
                  <span className="sa-card-top">
                    <b>{g.username}</b>
                    <span>{count(g)} {g.members === null ? '' : g.members === 1 ? 'student' : 'students'}</span>
                  </span>
                  <span className="sa-card-email muted">{g.email || 'No email'}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {sharing > 0 && (
          <p className="muted small-text">
            {sharing === 1 ? '1 gym has' : `${sharing} gyms have`} not connected a Google Sheet of their own, so
            they use the server's default sheet. That sheet is shared, so its students are counted once in the total.
          </p>
        )}
        {data?.gyms.some((g) => g.error) && (
          <p className="muted small-text">Open a gym marked "Can't read" to see why its sheet could not be opened.</p>
        )}
      </section>
    </div>
  );
}
