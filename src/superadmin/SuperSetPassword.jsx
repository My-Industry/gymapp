import { useState } from 'react';
import PasswordStrength from '../components/PasswordStrength.jsx';
import { passwordProblem } from '../lib/password.js';
import { setOwnerPassword } from '../lib/superadmin.js';

// Opened from the invitation email (/superadmin/set-password?token=...): choose your password once.
export default function SuperSetPassword({ onDone }) {
  const token = new URLSearchParams(window.location.search).get('token') || '';
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState(token ? '' : 'This link is incomplete. Open the link from your email again.');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const problem = passwordProblem(password) || (password !== again ? 'The two passwords are not the same.' : '');
    if (problem) return setError(problem);
    setBusy(true);
    setError('');
    const result = await setOwnerPassword(token, password);
    setBusy(false);
    if (result.ok) return onDone();
    setError(result.error);
    return undefined;
  }

  return (
    <div className="login-wrap">
      <form className="card login-card form" onSubmit={submit}>
        <div className="login-brand">
          <span className="logo" aria-hidden>🛡️</span>
          <h1>Choose your password</h1>
          <p className="muted">Super Admin · Gym Manager</p>
        </div>

        {error && <div className="alert error" role="alert">{error}</div>}

        <label>
          New password
          <input
            type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password" autoFocus required
          />
        </label>
        <PasswordStrength password={password} />
        <label>
          Type it again
          <input type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" required />
        </label>
        <button type="submit" className="primary" disabled={busy || !token}>{busy ? 'Saving…' : 'Save password'}</button>
      </form>
    </div>
  );
}
