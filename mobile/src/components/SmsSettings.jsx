// The card on the Settings screen: what is sent and when, with a button to the form.
import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { smsSummary } from '@lib/smsTemplate.js';
import { Alert, Button, Card, Facts, Hint } from '@/components/ui';
import * as api from '@/lib/api';
import { useAuth } from '@/state/auth';

export default function SmsSettings() {
  const { expire } = useAuth();
  const [state, setState] = useState({ settings: null, error: '' });

  const load = useCallback(() => {
    api.getSmsSettings().then(
      (data) => setState({ settings: data.settings, error: '' }),
      (err) => (err.unauthorized ? expire() : setState({ settings: null, error: err.message })),
    );
  }, [expire]);
  useFocusEffect(load); // again on the way back from the form

  const { settings, error } = state;
  return (
    <Card title="Text Message Configuration">
      {!settings && !error && <Hint>Loading…</Hint>}
      <Alert>{error}</Alert>
      {error ? <Button title="Try again" variant="secondary" onPress={load} /> : null}
      {settings && (
        <>
          <Facts rows={smsSummary(settings)} />
          <Button title="Configure" icon="options-outline" onPress={() => router.push('/sms')} />
        </>
      )}
    </Card>
  );
}
