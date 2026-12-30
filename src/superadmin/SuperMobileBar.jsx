import { useEffect, useRef, useState } from 'react';
import { SUPER_PATHS } from '../lib/superadmin.js';

const ITEMS = [
  { page: 'home', label: 'Dashboard', icon: '🏠' },
  { page: 'register', label: 'Register gym', icon: '➕' },
];

/** The phone-only top bar: ☰ opens the profile, the pages and sign out. (Wider screens use the header tabs.) */
export default function SuperMobileBar({ owner, page, go, onSignOut }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const escape = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const pick = (action) => () => { setOpen(false); action(); };

  return (
    <div className="mobile-bar" ref={ref}>
      <button type="button" className="menu-btn" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>
      <span className="mobile-title">Super Admin</span>
      <span className="menu-spacer" />
      {open && (
        <nav className="mobile-menu" aria-label="Super admin">
          <div className="menu-item profile">
            <span className="avatar" aria-hidden>🛡️</span>
            <span className="profile-name"><b>{owner}</b><small>Super admin</small></span>
          </div>
          {ITEMS.map((item) => (
            <button key={item.page} type="button" className={`menu-item ${page === item.page ? 'active' : ''}`}
              onClick={pick(() => go(SUPER_PATHS[item.page]))}>
              <span aria-hidden>{item.icon}</span>{item.label}
            </button>
          ))}
          <button type="button" className="menu-item" onClick={pick(onSignOut)}>
            <span aria-hidden>🚪</span>Sign out
          </button>
        </nav>
      )}
    </div>
  );
}
