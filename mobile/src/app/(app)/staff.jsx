// Staff (owner and Managers). No password is typed: the person gets an email with a link to create their own.
import { useCallback, useState } from 'react';
import { Alert as Popup, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { STAFF_ROLES } from '@lib/roles.js';
import { Alert, Badge, Button, Card, Chips, Empty, Field, Hint, Loader, Screen } from '@/components/ui';
import * as api from '@/lib/api';
import { useAuth } from '@/state/auth';

const EMPTY = { name: '', phone: '', email: '', role: 'trainer' };
const ROLE_CHIPS = STAFF_ROLES.map((r) => ({ value: r.key, label: r.label }));

export default function Staff() {
  const { expire, access } = useAuth();
  const [state, setState] = useState({ status: 'loading', staff: [], error: '' });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api.listStaff();
      setState({ status: 'ready', staff: data.staff, error: '' });
    } catch (err) {
      if (err.unauthorized) expire();
      else setState({ status: 'ready', staff: [], error: err.message });
    }
  }, [expire]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const run = async (task, done) => {
    if (busy) return;
    setBusy(true);
    setError('');
    setNote('');
    try {
      const data = await task();
      setState({ status: 'ready', staff: data.staff, error: '' });
      done?.();
    } catch (err) {
      if (err.unauthorized) expire();
      else setError(err.message);
    }
    setBusy(false);
  };

  const send = () => run(() => api.addStaff(form), () => {
    setNote(`An email has been sent to ${form.email.trim().toLowerCase()} so they can create their password.`);
    setForm(EMPTY);
    setOpen(false);
  });
  const resend = (s) => run(() => api.updateStaff(s.username, { resend: true }), () => setNote(`A new link was sent to ${s.email}.`));
  const changeRole = (s, role) => run(() => api.updateStaff(s.username, { role }), () => setNote(`${s.name} is now ${STAFF_ROLES.find((r) => r.key === role).label}.`));
  const confirmRemove = (s) => Popup.alert(`Remove ${s.name}?`, 'They will be signed out and can no longer log in.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => run(() => api.removeStaff(s.username)) },
  ]);

  if (access !== 'full') return <Screen><Empty title="Not available" text="Only the owner and Managers can manage staff." /></Screen>;

  const set = (field) => (value) => { setForm((f) => ({ ...f, [field]: value })); setError(''); };

  return (
    <Screen onRefresh={load} refreshing={false}>
      <Alert kind="success">{note}</Alert>
      <Alert>{error || state.error}</Alert>

      {open ? (
        <Card title="Add staff">
          <Field label="Name" value={form.name} onChangeText={set('name')} placeholder="Ravi Kumar" maxLength={60} autoCorrect={false} />
          <Field label="Phone number" value={form.phone} onChangeText={set('phone')} placeholder="98765 43210" keyboardType="phone-pad" />
          <Field
            label="Email address" value={form.email} onChangeText={set('email')} placeholder="ravi@example.com"
            keyboardType="email-address" autoCapitalize="none" autoCorrect={false} hint="The invitation goes here."
          />
          <Chips label="Role" options={ROLE_CHIPS} value={form.role} onChange={set('role')} />
          <Hint>{STAFF_ROLES.find((r) => r.key === form.role).help}</Hint>
          <Button title="Send invitation" icon="mail-outline" onPress={send} busy={busy} disabled={!form.name.trim() || !form.phone.trim() || !form.email.trim()} />
          <Button title="Cancel" variant="secondary" onPress={() => setOpen(false)} disabled={busy} />
        </Card>
      ) : (
        <Button title="Add staff" icon="person-add-outline" onPress={() => { setOpen(true); setNote(''); setError(''); }} />
      )}

      {state.status === 'loading' && <Loader />}
      {state.status === 'ready' && state.staff.length === 0 && !open && <Empty title="No staff yet" text="Add your trainers, managers and house keeping team." />}
      {state.staff.map((s) => (
        <Card key={s.username} title={s.name} right={<Badge kind={s.status === 'active' ? 'active' : 'expiring'} label={s.status === 'active' ? 'Active' : 'Invited'} />}>
          <Hint>{`${s.phone} · ${s.email}`}</Hint>
          <Hint>{`Signs in as ${s.login}`}</Hint>
          <Chips options={ROLE_CHIPS} value={s.role} onChange={(role) => (role !== s.role ? changeRole(s, role) : undefined)} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button title={s.status === 'active' ? 'Password link' : 'Resend'} icon="mail-outline" variant="secondary" small onPress={() => resend(s)} disabled={busy} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Remove" icon="trash-outline" variant="danger" small onPress={() => confirmRemove(s)} disabled={busy} />
            </View>
          </View>
        </Card>
      ))}
    </Screen>
  );
}
