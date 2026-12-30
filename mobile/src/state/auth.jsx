import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { accessOf, titleOf } from '@lib/roles.js';
import { gymNameFor } from '@lib/members.js';
import * as api from '@/lib/api';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  // status: 'loading' | 'in' | 'out'. `session` is { user, role } when signed in.
  const [auth, setAuth] = useState({ status: 'loading', session: null, notice: '' });

  useEffect(() => {
    let cancelled = false;
    api.fetchSession()
      .then((session) => {
        if (!cancelled) setAuth({ status: session ? 'in' : 'out', session, notice: '' });
      })
      .catch((err) => {
        if (!cancelled) setAuth({ status: 'out', session: null, notice: err.message });
      });
    return () => { cancelled = true; };
  }, []);

  const signIn = useCallback(async (username, password) => {
    const session = await api.login(username, password);
    setAuth({ status: 'in', session, notice: '' });
  }, []);

  const signOut = useCallback(async () => {
    try { await api.logout(); } catch { /* signed out on this phone either way */ }
    setAuth({ status: 'out', session: null, notice: '' });
  }, []);

  /** The server stopped accepting the session (it lasts 7 days). */
  const expire = useCallback(() => {
    setAuth({ status: 'out', session: null, notice: 'Please sign in again.' });
  }, []);

  const value = useMemo(() => ({
    status: auth.status,
    notice: auth.notice,
    user: auth.session?.user || '',
    isAdmin: auth.session?.role === 'admin',
    isOwner: auth.session?.role === 'superadmin', // the super admin console, not a gym
    access: accessOf(auth.session), // 'full' | 'trainer' | 'housekeeping'
    title: titleOf(auth.session), // Owner, Manager, Trainer or House Keeping
    gymName: gymNameFor(auth.session?.gym || auth.session?.user || ''),
    signIn,
    signOut,
    expire,
  }), [auth, signIn, signOut, expire]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
