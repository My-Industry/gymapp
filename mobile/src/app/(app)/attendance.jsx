// Who came through the door today (entries from the ZKTeco / eSSL machine), and the machine's registration.
import { useCallback, useState } from 'react';
import { Alert as Popup, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ATTENDANCE_INTRO, CONNECT_STEPS, MACHINES, TIPS, isOnline, machineSettings } from '@lib/attendance.js';
import { formatClock, shiftDay } from '@lib/checkins.js';
import { formatDate, todayISO } from '@lib/members.js';
import MiniCards from '@/components/MiniCards';
import { Alert, Badge, Button, Card, Facts, Field, Hint, Loader, Screen, styles } from '@/components/ui';
import * as api from '@/lib/api';
import { API_URL } from '@/lib/api';
import { useAuth } from '@/state/auth';

function Entries() {
  const { expire } = useAuth();
  const [date, setDate] = useState(() => todayISO());
  const [state, setState] = useState({ status: 'loading', data: null, error: '' });

  const load = useCallback(async (day) => {
    try {
      setState((s) => ({ ...s, status: s.data ? 'refreshing' : 'loading', error: '' }));
      setState({ status: 'ready', data: await api.loadAttendance(day), error: '' });
    } catch (err) {
      if (err.unauthorized) expire();
      else setState((s) => ({ status: 'error', data: s.data, error: err.message }));
    }
  }, [expire]);

  useFocusEffect(useCallback(() => { load(date); }, [load, date]));

  const people = state.data?.people || [];
  const today = todayISO();
  return (
    <Card title="Entries" right={<Text style={styles.muted}>{date === today ? 'Today' : formatDate(date)}</Text>}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Button title="Earlier" icon="chevron-back" variant="secondary" small onPress={() => setDate(shiftDay(date, -1))} /></View>
        <View style={{ flex: 1 }}><Button title="Later" icon="chevron-forward" variant="secondary" small disabled={date >= today} onPress={() => setDate(shiftDay(date, 1))} /></View>
        <View style={{ flex: 1 }}><Button title="Refresh" icon="refresh" variant="secondary" small onPress={() => load(date)} busy={state.status === 'refreshing'} /></View>
      </View>
      <Alert>{state.error}</Alert>
      {state.status === 'loading' && <Loader />}
      {state.data && (
        <Hint>{people.length === 0 ? 'Nobody scanned in on this day.' : `${people.length} ${people.length === 1 ? 'person' : 'people'} came in.`}</Hint>
      )}
      {people.map((p) => (
        <View key={p.key} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 6 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{p.name}</Text>
            <Text style={styles.muted}>{p.memberId || `User ID ${p.pin}`}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.cardTitle}>{formatClock(p.first)}</Text>
            {p.scans > 1 && <Text style={styles.muted}>{`last ${formatClock(p.last)} · ${p.scans} scans`}</Text>}
          </View>
        </View>
      ))}
    </Card>
  );
}

function Machines({ devices, setDevices, loadError }) {
  const { expire, isAdmin } = useAuth();
  const [error, setError] = useState('');
  const [form, setForm] = useState({ serial: '', name: '' });
  const [busy, setBusy] = useState(false);

  const run = useCallback(async (task) => {
    setBusy(true);
    setError('');
    try {
      setDevices((await task()).devices);
      return true;
    } catch (err) {
      if (err.unauthorized) expire(); else setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  }, [expire, setDevices]);

  const add = async () => {
    if (await run(() => api.addDevice(form.serial, form.name))) setForm({ serial: '', name: '' });
  };
  const confirmRemove = (d) => Popup.alert(
    'Remove this machine?',
    `${d.name || d.serial} will stop sending entries. Nothing already saved is deleted.`,
    [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => run(() => api.removeDevice(d.serial)) }],
  );

  const settings = machineSettings(API_URL);
  return (
    <Card title={devices.length ? 'Door machine' : 'Connect your Biometric Attendance Device'}>
      <Alert>{error || loadError}</Alert>
      {devices.length === 0 && (
        <Hint>No attendance device is connected yet. Once you connect one, the people who scan in at your door show up here.</Hint>
      )}
      {devices.map((d) => (
        <View key={d.serial} style={{ gap: 6, paddingVertical: 6 }}>
          <Facts rows={[
            [d.name || 'Door machine', d.serial],
            ['Status', <Badge key="s" kind={isOnline(d.lastSeen) ? 'active' : 'existing'} label={isOnline(d.lastSeen) ? 'Connected' : d.lastSeen ? 'Not seen lately' : 'Waiting for the machine'} />],
          ]} />
          {isAdmin && <Button title="Remove" variant="danger" small onPress={() => confirmRemove(d)} disabled={busy} />}
        </View>
      ))}

      {isAdmin ? (
        <>
          <Field label="Serial number" value={form.serial} onChangeText={(v) => setForm((f) => ({ ...f, serial: v }))}
            autoCapitalize="characters" autoCorrect={false} placeholder="e.g. CEXA123456789" />
          <Field label="Name" optional value={form.name} onChangeText={(v) => setForm((f) => ({ ...f, name: v }))} placeholder="Front door" maxLength={40} />
          <Button title="Add machine" onPress={add} busy={busy} disabled={!form.serial.trim()} />
        </>
      ) : <Hint>Only an admin can add or remove a machine.</Hint>}

      <Text style={styles.cardTitle}>Connect it</Text>
      {CONNECT_STEPS.map((step, i) => <Text key={step} style={styles.muted}>{`${i + 1}. ${step}`}</Text>)}
      {settings.address ? (
        <Facts rows={[['Server address', settings.address], ['Port', settings.port], ['HTTPS', settings.https ? 'On (if the machine has the option)' : 'Off']]} />
      ) : null}
    </Card>
  );
}

export default function Attendance() {
  const { expire } = useAuth();
  const [devices, setDevices] = useState(null); // null while loading
  const [loadError, setLoadError] = useState('');

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    api.loadDevices()
      .then((data) => { if (!cancelled) { setDevices(data.devices); setLoadError(''); } })
      .catch((err) => {
        if (cancelled) return;
        if (err.unauthorized) expire();
        else { setLoadError(err.message); setDevices((d) => d || []); }
      });
    return () => { cancelled = true; };
  }, [expire]));

  return (
    <Screen>
      <Card title={ATTENDANCE_INTRO.title} right={<Badge kind="soon" label={ATTENDANCE_INTRO.badge} />}>
        <Text style={styles.muted}>{ATTENDANCE_INTRO.lead}</Text>
        <Hint>{ATTENDANCE_INTRO.note}</Hint>
      </Card>
      {devices === null && <Loader />}
      {devices?.length > 0 && <Entries />}
      {devices && <Machines devices={devices} setDevices={setDevices} loadError={loadError} />}
      <Card title="Machines that work">
        {MACHINES.map((m) => (
          <Text key={m.brand} style={styles.muted}>{`${m.brand} (${m.models}) · ${m.status}\n${m.text}`}</Text>
        ))}
      </Card>
      <Card title="Before you buy a machine"><MiniCards items={TIPS} /></Card>
    </Screen>
  );
}
