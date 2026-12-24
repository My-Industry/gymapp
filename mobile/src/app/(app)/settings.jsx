// Profile, and (for admins) the gym's own Google Sheet and SMS messages.
import { useEffect, useState } from 'react';
import { Alert as Popup } from 'react-native';
import { router } from 'expo-router';
import SmsSettings from '@/components/SmsSettings';
import { Alert, Button, Card, Facts, Field, Hint, LinkButton, Screen } from '@/components/ui';
import * as api from '@/lib/api';
import { openLink } from '@/lib/links';
import { useAuth } from '@/state/auth';
import { useMembers } from '@/state/members';

const EMPTY = { serviceEmail: '', privateKey: '', sheetLink: '' };

function SheetConnection() {
  const { expire } = useAuth();
  const { refresh } = useMembers();
  const [state, setState] = useState({ status: 'loading', info: null, error: '' });
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const fail = (err) => { if (err.unauthorized) expire(); else setError(err.message); };

  useEffect(() => {
    let cancelled = false;
    api.getConnection()
      .then((info) => { if (!cancelled) setState({ status: 'ready', info, error: '' }); })
      .catch((err) => {
        if (cancelled) return;
        if (err.unauthorized) expire();
        else setState({ status: 'error', info: null, error: err.message });
      });
    return () => { cancelled = true; };
  }, [expire]);

  const set = (field) => (value) => { setForm((f) => ({ ...f, [field]: value })); setError(''); };

  const change = async (task) => {
    setBusy(true);
    setError('');
    try {
      const info = await task();
      setState({ status: 'ready', info, error: '' });
      setForm(EMPTY); // don't keep the key on the screen
      refresh();
    } catch (err) {
      fail(err);
    }
    setBusy(false);
  };

  const confirmDisconnect = () => Popup.alert(
    'Disconnect this Google Sheet?',
    'The app will stop using it. Your sheet is not deleted.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Disconnect', style: 'destructive', onPress: () => change(api.disconnectSheet) },
    ],
  );

  const { info } = state;

  return (
    <Card title="Google Sheets">
      {state.status === 'loading' && <Hint>Checking…</Hint>}
      <Alert>{state.error || error}</Alert>

      {state.status === 'ready' && info.connected && (
        <>
          <Facts rows={[['Service account', info.serviceEmail]]} />
          <Button title="Open the sheet" icon="open-outline" variant="secondary" onPress={() => openLink(`https://docs.google.com/spreadsheets/d/${info.sheetId}`)} />
          <Button title="Disconnect" variant="danger" onPress={confirmDisconnect} busy={busy} />
        </>
      )}

      {state.status === 'ready' && !info.connected && (
        <>
          <Hint>Connect your own Google Sheet and your members, monthly records and history are stored there.</Hint>
          <Field label="Service account email" value={form.serviceEmail} onChangeText={set('serviceEmail')}
            autoCapitalize="none" autoCorrect={false} keyboardType="email-address"
            placeholder="gym-app@your-project.iam.gserviceaccount.com" />
          <Field label="Private key" multiline value={form.privateKey} onChangeText={set('privateKey')}
            autoCapitalize="none" autoCorrect={false} placeholder={'-----BEGIN PRIVATE KEY-----\n…'}
            hint="The private_key from your key file. It is encrypted before it is saved and never shown again." />
          <Field label="Google Sheet link" value={form.sheetLink} onChangeText={set('sheetLink')}
            autoCapitalize="none" autoCorrect={false} placeholder="https://docs.google.com/spreadsheets/d/…"
            hint="Share this sheet with the service account email and give it Editor access." />
          <Button title="Connect" onPress={() => change(() => api.connectSheet(form))} busy={busy}
            disabled={!form.serviceEmail || !form.privateKey || !form.sheetLink} />
        </>
      )}
      <LinkButton title="Need help?" onPress={() => router.push('/sheet-help')} />
    </Card>
  );
}

export default function Settings() {
  const { user, isAdmin, title } = useAuth();

  return (
    <Screen>
      <Card title="Profile">
        <Facts rows={[['Username', user], ['Role', title]]} />
      </Card>
      {isAdmin
        ? (
          <>
            <SheetConnection />
            <SmsSettings />
          </>
        )
        : <Card><Hint>Only an admin can connect a Google Sheet or change these settings.</Hint></Card>}
    </Screen>
  );
}
