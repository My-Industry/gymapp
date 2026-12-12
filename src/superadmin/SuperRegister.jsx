import { useState } from 'react';
import PasswordStrength from '../components/PasswordStrength.jsx';
import { SUPER_PATHS, registerGym } from '../lib/superadmin.js';

const EMPTY = { username: '', email: '', password: '' };

// Creates a gym: an account its owner can sign in with at the normal login page.
export default function SuperRegister({ go, onSignedOut }) {
  const [form, setForm] = useState(EMPTY);
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null); // { user, password } just registered
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const result = await registerGym(form);
    setBusy(false);
    if (result.signedOut) return onSignedOut();
    if (result.error) return setError(result.error);
    setCreated({ user: result.user, password: form.password });
    setForm(EMPTY);
    setShow(false);
    return undefined;
  }

  return (
    <div className="card narrow">
      <h2>Register new gym</h2>

      {created && (
        <div className="alert success" role="status">
          <b>{created.user}</b> is registered. Give them these sign-in details (this is the only time the password is shown):
          <div className="sa-creds mono">
            <div>Username: {created.user}</div>
            <div>Password: {created.password}</div>
          </div>
          <button type="button" className="link" onClick={() => go(SUPER_PATHS.home)}>Back to dashboard</button>
        </div>
      )}
      {error && <div className="alert error" role="alert">{error}</div>}

      <form className="form" onSubmit={submit}>
        <label>
          Gym username
          <input
            type="text" value={form.username} onChange={set('username')} required
            autoCapitalize="none" autoComplete="off" autoFocus
          />
          <span className="hint muted">3–32 characters: letters, numbers, dot, dash or underscore. It is also the gym's name in emails.</span>
        </label>
        <label>
          Owner's email
          <input type="email" value={form.email} onChange={set('email')} required autoComplete="off" />
          <span className="hint muted">Used if the gym owner forgets their password.</span>
        </label>
        <label>
          Password
          <input type={show ? 'text' : 'password'} value={form.password} onChange={set('password')} required autoComplete="new-password" />
        </label>
        <PasswordStrength password={form.password} />
        <label className="check">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
          Show password
        </label>
        <button type="submit" className="primary" disabled={busy}>{busy ? 'Registering…' : 'Register gym'}</button>
      </form>
    </div>
  );
}
