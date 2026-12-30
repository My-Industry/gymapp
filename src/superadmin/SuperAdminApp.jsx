import { useCallback, useEffect, useState } from 'react';
import SuperLogin from './SuperLogin.jsx';
import SuperHome from './SuperHome.jsx';
import SuperGym from './SuperGym.jsx';
import SuperRegister from './SuperRegister.jsx';
import SuperSetPassword from './SuperSetPassword.jsx';
import SuperForgot from './SuperForgot.jsx';
import SuperMobileBar from './SuperMobileBar.jsx';
import { SUPER_PATHS, fetchOwner, ownerLogout, superPage } from '../lib/superadmin.js';

// The owner's console: login, dashboard, register a gym. Pages live under /superadmin/...
export default function SuperAdminApp() {
  const [path, setPath] = useState(window.location.pathname);
  const [owner, setOwner] = useState({ status: 'loading', user: null, notice: '', success: '' }); // status: 'loading' | 'in' | 'out'

  const go = useCallback((to, { replace = false } = {}) => {
    window.history[replace ? 'replaceState' : 'pushState'](null, '', to);
    setPath(to.split('?')[0]);
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Keep this console out of search engines and out of the browser tab title of the gym app.
  useEffect(() => {
    const before = document.title;
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    document.title = 'Super Admin · Gym Manager';
    return () => { document.title = before; meta.remove(); };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchOwner()
      .then((user) => { if (!cancelled) setOwner({ status: user ? 'in' : 'out', user, notice: '' }); })
      .catch((err) => { if (!cancelled) setOwner({ status: 'out', user: null, notice: err.message }); });
    return () => { cancelled = true; };
  }, []);

  const page = superPage(path);

  // Put the address bar where the person really is (signed out -> login, signed in -> not the login page).
  useEffect(() => {
    if (owner.status === 'out' && page !== 'login' && page !== 'set-password' && page !== 'forgot') go(SUPER_PATHS.login, { replace: true });
    if (owner.status === 'in' && (page === 'login' || page === 'forgot')) go(SUPER_PATHS.home, { replace: true });
  }, [owner.status, page, go]);

  const signedOut = useCallback((notice = '') => {
    setOwner({ status: 'out', user: null, notice });
    go(SUPER_PATHS.login, { replace: true });
  }, [go]);
  const sessionEnded = useCallback(() => signedOut('Your session ended. Please sign in again.'), [signedOut]);
  async function logout() {
    await ownerLogout();
    signedOut();
  }

  if (owner.status === 'loading') {
    return <div className="login-wrap"><p className="muted">Loading…</p></div>;
  }
  if (page === 'set-password') {
    return (
      <SuperSetPassword
        onDone={() => {
          setOwner({ status: 'out', user: null, notice: '', success: 'Your password is saved. Sign in with it.' });
          go(SUPER_PATHS.login, { replace: true });
        }}
      />
    );
  }
  if (owner.status === 'out' && page === 'forgot') return <SuperForgot onBack={() => go(SUPER_PATHS.login)} />;
  if (owner.status === 'out') {
    return (
      <SuperLogin
        onForgot={() => go(SUPER_PATHS.forgot)}
        notice={owner.notice}
        success={owner.success}
        onLogin={(user) => { setOwner({ status: 'in', user, notice: '' }); go(SUPER_PATHS.home, { replace: true }); }}
      />
    );
  }
  if (page === 'login' || page === 'forgot') return null; // the effect above is moving them to the dashboard

  const Page = { register: SuperRegister, gym: SuperGym }[page] || SuperHome;
  return (
    <div className="app sa">
      <header className="topbar">
        <SuperMobileBar owner={owner.user} page={page} go={go} onSignOut={logout} />
        <div className="brand desktop-only">
          <span className="logo" aria-hidden>🛡️</span>
          <div>
            <h1>Super Admin</h1>
            <p>Gym Manager · owner console</p>
          </div>
        </div>
        <nav className="tabs desktop-only" aria-label="Super admin">
          <button className={`tab ${page === 'home' ? 'active' : ''}`} onClick={() => go(SUPER_PATHS.home)}>Dashboard</button>
          <button className={`tab ${page === 'register' ? 'active' : ''}`} onClick={() => go(SUPER_PATHS.register)}>Register gym</button>
        </nav>
        <div className="sa-user desktop-only">
          <span className="muted">{owner.user}</span>
          <button className="secondary" onClick={logout}>Sign out</button>
        </div>
      </header>
      <main>
        <Page go={go} onSignedOut={sessionEnded} />
      </main>
    </div>
  );
}
