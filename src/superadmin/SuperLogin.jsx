import { useState } from 'react';
import { ownerLogin } from '../lib/superadmin.js';

export default function SuperLogin({ onLogin, onForgot, notice = '', success = '' }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const result = await ownerLogin(username, password);
    setBusy(false);
    if (result.user) onLogin(result.user);
    else {
      setError(result.error);
      setPassword('');
    }
  }

  return (
    <div className="login-wrap">
      <form className="card login-card form" onSubmit={submit}>
        <div className="login-brand">
          <span className="logo" aria-hidden>🛡️</span>
          <h1>Super Admin</h1>
          <p className="muted">Gym Manager owner console</p>
        </div>

        {success && !error && <div className="alert success" role="status">{success}</div>}
        {(error || notice) && <div className="alert error" role="alert">{error || notice}</div>}

        <label>
          Username
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            autoFocus
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        <button type="button" className="link forgot-link" onClick={onForgot}>Forgot password?</button>
        <button type="submit" className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}
