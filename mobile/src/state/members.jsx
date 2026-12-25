import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import * as api from '@/lib/api';
import { useAuth } from '@/state/auth';

const MembersContext = createContext(null);
export const useMembers = () => useContext(MembersContext);

export const NO_FILTERS = { status: 'all', gymPackage: 'all', plan: 'all' };
const NO_HISTORY = { status: 'idle', months: [], error: '', code: '', stale: true };

export function MembersProvider({ children }) {
  const { expire, access } = useAuth();
  const [members, setMembers] = useState([]);
  const [load, setLoad] = useState({ status: 'loading', error: '', code: '' }); // 'loading' | 'ready' | 'error'
  const [refreshing, setRefreshing] = useState(false);
  const [warning, setWarning] = useState('');
  const [history, setHistory] = useState(NO_HISTORY); // the monthly records, read when a screen needs them
  const [filters, setFilters] = useState(NO_FILTERS); // Members tab; Home's tiles set the status

  // Sheet calls run one at a time so their answers can't arrive out of order.
  const queue = useRef(Promise.resolve());
  const run = useCallback((task) => {
    const next = queue.current.then(task).catch((err) => {
      if (err.unauthorized) expire();
      throw err;
    });
    queue.current = next.catch(() => {});
    return next;
  }, [expire]);

  const staleHistory = () => setHistory((h) => ({ ...h, stale: true }));

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setWarning('');
    try {
      const data = await run(api.loadMembers);
      setMembers(data.members);
      setLoad({ status: 'ready', error: '', code: '' });
      if (data.warning) setWarning(data.warning);
      staleHistory();
    } catch (err) {
      // A failed pull-to-refresh keeps the list that is already on screen.
      setLoad((l) => (l.status === 'ready' && err.code !== 'not-configured'
        ? l
        : { status: 'error', error: err.message, code: err.code }));
      setWarning(err.message);
    } finally {
      setRefreshing(false);
    }
  }, [run]);

  // House Keeping has no access to members: nothing to load.
  useEffect(() => {
    if (access === 'housekeeping') setLoad({ status: 'ready', error: '', code: '' });
    else refresh();
  }, [refresh, access]);

  /** Applies the server's answer to a change. */
  const apply = (data) => {
    setMembers(data.members);
    setWarning(data.warning || '');
    staleHistory();
  };

  const addMember = useCallback((member) => run(async () => {
    const data = await api.addMembers([member]);
    apply(data);
    if (data.skipped.length) throw new Error(`${data.skipped[0].name}: ${data.skipped[0].reason}.`);
    return data.members.find((m) => m.phone === member.phone) || member;
  }), [run]);

  const editMember = useCallback((member) => run(async () => apply(await api.updateMember(member))), [run]);
  const removeMember = useCallback((id) => run(async () => apply(await api.deleteMember(id))), [run]);
  const remind = useCallback((id) => run(() => api.sendReminder(id)), [run]);
  const sendSms = useCallback((id) => run(() => api.sendSms(id)), [run]);

  // Reading a photograph stays out of the queue, so opening a card doesn't hold up saving a change.
  const loadPhoto = useCallback((id) => api.loadPhoto(id), []);
  const savePhoto = useCallback((id, data) => run(() => api.savePhoto(id, data)), [run]);

  const loadingHistory = useRef(false);
  const loadHistory = useCallback(async () => {
    if (loadingHistory.current) return;
    loadingHistory.current = true;
    setHistory((h) => ({ ...h, status: 'loading', error: '', stale: false }));
    try {
      const { months } = await run(api.loadHistory);
      setHistory((h) => ({ ...h, status: 'ready', months, error: '', code: '' }));
    } catch (err) {
      setHistory((h) => ({ ...h, status: 'error', error: err.message, code: err.code, stale: false }));
    } finally {
      loadingHistory.current = false;
    }
  }, [run]);

  const value = useMemo(() => ({
    members, load, refreshing, warning, history, filters,
    setFilters, refresh, addMember, editMember, removeMember, remind, sendSms, loadHistory, loadPhoto, savePhoto,
  }), [members, load, refreshing, warning, history, filters, refresh, addMember, editMember, removeMember, remind, sendSms, loadHistory, loadPhoto, savePhoto]);

  return <MembersContext.Provider value={value}>{children}</MembersContext.Provider>;
}
