// The card on the Settings screen: what is sent and when, with a button to the form.
import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { smsSentLabel, smsSummary } from '@lib/smsTemplate.js';
import { Alert, Button, Card, Facts, Hint } from '@/components/ui';
import * as api from '@/lib/api';
import { useAuth } from '@/state/auth';

export default function SmsSettings() {
  const { expire } = useAuth();
  const [state, setState] = useState({ settings: null, sent: null, error: '' });

  const load = useCallback(() => {
    api.getSmsSettings().then(
      (data) => setState({ settings: data.settings, sent: data.sent, error: '' }),
      (err) => (err.unauthorized ? expire() : setState({ settings: null, error: err.message })),
    );
  }, [expire]);
  useFocusEffect(load); // again on the way back from the form

  const { settings, sent, error } = state;
  return (
    <Card title="Text Message Configuration">
      {!settings && !error && <Hint>Loading…</Hint>}
      <Alert>{error}</Alert>
      {error ? <Button title="Try again" variant="secondary" onPress={load} /> : null}
      {settings && (
        <>
          <Facts rows={smsSummary(settings)} />
          {sent ? <Hint>{smsSentLabel(sent.total)}</Hint> : null}
          <Button title="Configure" icon="options-outline" onPress={() => router.push('/sms')} />
        </>
      )}
    </Card>
  );
}
