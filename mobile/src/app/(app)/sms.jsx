// Text Message Configuration: when to send, and the values that go into the fixed messages.
// The phone version of src/components/SmsConfigPage.jsx.
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AFTER_DAYS_MAX, APP_NAME_MAX, BEFORE_DAYS_MAX, GYM_NAME_MAX, SMS_KINDS, fillSms, smsParts, smsSentRows, templateText,
} from '@lib/smsTemplate.js';
import { Alert, Button, Card, Chips, Facts, Field, Hint, LinkButton, Screen } from '@/components/ui';
import * as api from '@/lib/api';
import { useAuth } from '@/state/auth';
import { colors } from '@/theme';

const EXAMPLE = { name: 'Ravi Kumar', expiryDate: '2026-12-22' };
const digits = (v) => v.replace(/\D/g, '');

function Toggle({ label, value, onChange }) {
  return (
    <View style={own.toggle}>
      <Text style={own.toggleLabel}>{label}</Text>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange}
        trackColor={{ true: colors.accent, false: colors.border }} thumbColor="#fff" />
    </View>
  );
}

export default function Sms() {
  const { expire, gymName, isAdmin } = useAuth();
  const insets = useSafeAreaInsets(); // keeps Save above the phone's home bar
  const [form, setForm] = useState(null); // null until loaded
  const [blocker, setBlocker] = useState(''); // why the server wouldn't send automatically
  const [sent, setSent] = useState(null); // { auto, manual, total }
  const [status, setStatus] = useState({ state: 'idle', error: '' }); // 'idle' | 'saving' | 'saved' | 'error'

  const [previews, setPreviews] = useState({}); // which previews are open; all hidden at first

  // "Settings saved" goes away by itself; an error stays until something is changed.
  useEffect(() => {
    if (status.state !== 'saved') return undefined;
    const timer = setTimeout(() => setStatus({ state: 'idle', error: '' }), 4000);
    return () => clearTimeout(timer);
  }, [status.state]);

  const fail = useCallback((err) => {
    if (err.unauthorized) expire();
    else setStatus({ state: 'error', error: err.message });
  }, [expire]);

  const show = (data) => {
    setForm(data.settings);
    setBlocker(data.autoBlocker || '');
    setSent(data.sent || null); // an older server doesn't send it
  };

  const load = useCallback(() => {
    setStatus({ state: 'idle', error: '' });
    api.getSmsSettings().then(show, fail);
  }, [fail]);
  useEffect(load, [load]);

  const set = (key) => (value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setStatus({ state: 'idle', error: '' });
  };

  const save = async () => {
    setStatus({ state: 'saving', error: '' });
    try {
      // The number boxes hold text while typing; the server checks the range.
      show(await api.saveSmsSettings({ ...form, beforeDays: Number(form.beforeDays), afterDays: Number(form.afterDays) }));
      setStatus({ state: 'saved', error: '' });
    } catch (err) {
      fail(err);
    }
  };

  if (!isAdmin) return <Screen><Card><Hint>Only an admin can change these settings.</Hint></Card></Screen>;
  if (!form) {
    return (
      <Screen>
        <Card>
          {status.error ? <Button title="Try again" variant="secondary" onPress={load} /> : <Hint>Loading…</Hint>}
          <Alert>{status.error}</Alert>
        </Card>
      </Screen>
    );
  }

  return (
    <View style={own.page}>
    <Screen>
      <Card title="Plan expiring soon: renew message">
        <Toggle label="Send automatically" value={form.autoBefore} onChange={set('autoBefore')} />
        <Field label="Days before expiry" keyboardType="number-pad" maxLength={2} value={String(form.beforeDays)}
          onChangeText={(v) => set('beforeDays')(digits(v))} hint={`1 to ${BEFORE_DAYS_MAX}`} />
      </Card>

      <Card title="Plan expired">
        <Toggle label="Send automatically" value={form.autoAfter} onChange={set('autoAfter')} />
        <Chips label="How often" value={form.every} onChange={set('every')}
          options={[{ value: 1, label: 'Daily' }, { value: 2, label: 'Every other day' }]} />
        <Field label="Stop after (days)" keyboardType="number-pad" maxLength={2} value={String(form.afterDays)}
          onChangeText={(v) => set('afterDays')(digits(v))} hint={`1 to ${AFTER_DAYS_MAX}`} />
      </Card>

      <Card title="Your values">
        <Field label="{{gym name}}" maxLength={GYM_NAME_MAX} placeholder={gymName} value={form.gymName} onChangeText={set('gymName')} />
        <Field label="{{gym app}}" optional maxLength={APP_NAME_MAX} placeholder="Your gym app's name or link"
          autoCapitalize="none" value={form.appName} onChangeText={set('appName')} />
        <Hint>{'{{name}}, {{date}} (expiry date) and {{when}} (such as “expires in 2 days”) are filled in for each member.'}</Hint>
      </Card>

      <Card title="Messages">
        <Hint>Same wording as the WhatsApp reminder. You change only your values above.</Hint>
        {SMS_KINDS.map(({ key, label }) => {
          const example = fillSms(key, form, { member: EXAMPLE, gym: gymName, daysLeft: key === 'expired' ? -1 : Number(form.beforeDays) });
          return (
            <View key={key} style={own.group}>
              <Text style={own.heading}>{label}</Text>
              <Text style={own.message}>
                {templateText(key, form).split(/(\{\{[^}]+\}\})/).map((part, i) => (
                  part.startsWith('{{') ? <Text key={i} style={own.field}>{part}</Text> : part
                ))}
              </Text>
              <Hint>{`Counts as about ${smsParts(example)} SMS per member.`}</Hint>
              <LinkButton title={previews[key] ? 'Hide preview' : 'Preview'} onPress={() => setPreviews((p) => ({ ...p, [key]: !p[key] }))} />
              {previews[key] && <Text style={own.message}>{example}</Text>}
            </View>
          );
        })}
      </Card>

      <Hint>Automatic messages go out once a day at about 10 am (India). Renewed and inactive members are left out.</Hint>
      {blocker && (form.autoBefore || form.autoAfter) ? <Hint tone="bad">{blocker}</Hint> : null}

      {sent ? (
        <Card title="Messages sent">
          <Facts rows={smsSentRows(sent)} />
          <Hint>One for each message to a member. A long message can use about 2 SMS.</Hint>
        </Card>
      ) : null}
    </Screen>
      {/* Stays at the bottom of the screen, so Save never needs scrolling to. */}
      <View style={[own.footer, { paddingBottom: 12 + insets.bottom }]}>
        {status.state === 'saved' && <Alert kind="success">Settings saved.</Alert>}
        <Alert>{status.error}</Alert>
        <Button title="Save" onPress={save} busy={status.state === 'saving'} />
      </View>
    </View>
  );
}

const own = StyleSheet.create({
  page: { flex: 1 },
  footer: { gap: 8, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border },
  group: { gap: 6 },
  heading: { fontSize: 15, fontWeight: '700', color: colors.text },
  message: { backgroundColor: colors.neutralBg, color: colors.text, borderRadius: 10, padding: 10, fontSize: 13.5, lineHeight: 19 },
  field: { color: colors.accent, fontWeight: '700' },
  toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  toggleLabel: { flex: 1, fontSize: 14.5, color: colors.text },
});
