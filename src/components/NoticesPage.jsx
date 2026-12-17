import { useEffect, useRef, useState } from 'react';
import { addNotice, listNotices, removeNotice } from '../lib/storage.js';

const when = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

// Instructions and notices from management. Everyone signed in reads them; the owner and Managers post and delete.
export default function NoticesPage({ canPost, onUnauthorized }) {
  const [state, setState] = useState({ status: 'loading', notices: [], error: '' });
  const [form, setForm] = useState({ title: '', message: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const unauthorized = useRef(onUnauthorized);
  unauthorized.current = onUnauthorized;

  useEffect(() => {
    let cancelled = false;
    listNotices()
      .then((data) => { if (!cancelled) setState({ status: 'ready', notices: data.notices, error: '' }); })
      .catch((err) => {
        if (cancelled) return;
        if (err.unauthorized) { unauthorized.current?.(); return; }
        setState({ status: 'error', notices: [], error: err.message });
      });
    return () => { cancelled = true; };
  }, []);

  async function run(task, done) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const data = await task();
      setState({ status: 'ready', notices: data.notices, error: '' });
      done?.();
    } catch (err) {
      if (err.unauthorized) unauthorized.current?.();
      else setError(err.message);
    }
    setBusy(false);
  }

  const post = (e) => { e.preventDefault(); run(() => addNotice(form), () => setForm({ title: '', message: '' })); };
  const remove = (n) => { if (window.confirm(`Delete "${n.title}"?`)) run(() => removeNotice(n.id)); };

  return (
    <div className="settings">
      {canPost && (
        <form className="card narrow form" onSubmit={post}>
          <h2>Post a notice</h2>
          <label>
            Title
            <input type="text" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={80} placeholder="Deep clean on Sunday" required />
          </label>
          <label>
            Instructions
            <textarea rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} maxLength={1000} placeholder="What should the team do?" />
          </label>
          <button className="primary" type="submit" disabled={busy || !form.title.trim()}>{busy ? 'Posting…' : 'Post notice'}</button>
        </form>
      )}

      <div className="card narrow">
        <h2>Notices</h2>
        {state.status === 'loading' && <p className="muted">Loading…</p>}
        {state.status === 'error' && <div className="alert error" role="alert">{state.error}</div>}
        {error && <div className="alert error" role="alert">{error}</div>}
        {state.status === 'ready' && state.notices.length === 0 && <p className="muted small-text">No notices from management yet.</p>}
        <ul className="staff-list">
          {state.notices.map((n) => (
            <li key={n.id}>
              <div>
                <b>{n.title}</b>
                {n.message && <p className="notice-text">{n.message}</p>}
                <div className="muted small-text">{n.by} · {when(n.createdAt)}</div>
              </div>
              {canPost && <button className="link danger" type="button" onClick={() => remove(n)} disabled={busy}>Delete</button>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
