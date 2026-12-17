// Instructions and notices from management. Everyone signed in reads them; the owner and Managers post and delete.
import { useCallback, useState } from 'react';
import { Alert as Popup, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Alert, Button, Card, Empty, Field, Hint, Loader, Screen } from '@/components/ui';
import * as api from '@/lib/api';
import { useAuth } from '@/state/auth';
import { colors } from '@/theme';

const when = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

export default function NoticesView() {
  const { access, expire } = useAuth();
  const canPost = access === 'full';
  const [state, setState] = useState({ status: 'loading', notices: [], error: '' });
  const [form, setForm] = useState({ title: '', message: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setState((s) => ({ ...s, error: '' }));
      const data = await api.listNotices();
      setState({ status: 'ready', notices: data.notices, error: '' });
    } catch (err) {
      if (err.unauthorized) expire();
      else setState((s) => ({ ...s, status: 'ready', error: err.message }));
    }
  }, [expire]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const run = async (task, done) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const data = await task();
      setState({ status: 'ready', notices: data.notices, error: '' });
      done?.();
    } catch (err) {
      if (err.unauthorized) expire();
      else setError(err.message);
    }
    setBusy(false);
  };

  const post = () => run(() => api.addNotice(form), () => setForm({ title: '', message: '' }));
  const confirmDelete = (n) => Popup.alert(`Delete "${n.title}"?`, undefined, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => run(() => api.removeNotice(n.id)) },
  ]);

  return (
    <Screen onRefresh={load} refreshing={false}>
      {canPost && (
        <Card title="Post a notice">
          <Field label="Title" value={form.title} onChangeText={(title) => setForm((f) => ({ ...f, title }))} maxLength={80} placeholder="Deep clean on Sunday" />
          <Field label="Instructions" optional multiline value={form.message} onChangeText={(message) => setForm((f) => ({ ...f, message }))} maxLength={1000} placeholder="What should the team do?" />
          <Alert>{error}</Alert>
          <Button title="Post notice" icon="megaphone-outline" onPress={post} busy={busy} disabled={!form.title.trim()} />
        </Card>
      )}

      <Alert>{state.error}</Alert>
      {state.status === 'loading' && <Loader />}
      {state.status === 'ready' && state.notices.length === 0 && (
        <Empty title="No notices yet" text="Instructions from management will show up here." />
      )}
      {state.notices.map((n) => (
        <Card key={n.id} title={n.title}>
          {n.message ? <Text style={own.text}>{n.message}</Text> : null}
          <Hint>{`${n.by} · ${when(n.createdAt)}`}</Hint>
          {canPost && <Button title="Delete" icon="trash-outline" variant="danger" small onPress={() => confirmDelete(n)} />}
        </Card>
      ))}
    </Screen>
  );
}

const own = StyleSheet.create({
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
});
