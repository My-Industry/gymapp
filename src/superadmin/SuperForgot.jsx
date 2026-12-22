import { useState } from 'react';
import { forgotOwnerPassword } from '../lib/superadmin.js';

// "Forgot password?" for a super admin: type the email on file and a one-hour reset link is sent to it.
export default function SuperForgot({ onBack }) {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const result = await forgotOwnerPassword(email);
    setBusy(false);
    if (result.error) setError(result.error);
    else setMessage(result.message);
  }

  return (
    <div className="login-wrap">
      <form className="card login-card form" onSubmit={submit}>
        <div className="login-brand">
          <span className="logo" aria-hidden>🛡️</span>
          <h1>Forgot password?</h1>
          <p className="muted">Super Admin · Gym Manager</p>
        </div>

        {error && <div className="alert error" role="alert">{error}</div>}
        {message ? (
          <div className="alert success" role="status">{message}</div>
        ) : (
          <>
            <p className="muted small-text">Type the email address of your super admin account. We will send a link to choose a new password.</p>
            <label>
              Email address
              <input
                type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                autoComplete="email" autoCapitalize="none" autoFocus required
              />
            </label>
            <button type="submit" className="primary" disabled={busy || !email.trim()}>{busy ? 'Sending…' : 'Send reset link'}</button>
          </>
        )}
        <button type="button" className="link center" onClick={onBack}>Back to sign in</button>
      </form>
    </div>
  );
}
