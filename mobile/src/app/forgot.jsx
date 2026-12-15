import { useState } from 'react';
import { router } from 'expo-router';
import { Alert, Button, Card, Field, Hint, Screen } from '@/components/ui';
import * as api from '@/lib/api';

// The emailed link opens the website, where the new password is chosen.
export default function Forgot() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const data = await api.forgotPassword(email);
      setMessage(data.message || "If that email has an account, we've sent a link to reset the password.");
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  if (message) {
    return (
      <Screen>
        <Card title="Check your email">
          <Alert kind="success">{message}</Alert>
          <Hint>The link works for one hour. Didn’t get it? Check your spam folder, or try again.</Hint>
        </Card>
        <Button title="Back to sign in" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Card>
        <Hint>Enter the email you signed up with and we’ll send you a reset link.</Hint>
        <Field label="Email address" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false}
          keyboardType="email-address" placeholder="you@gmail.com" />
        <Alert>{error}</Alert>
        <Button title="Send reset link" onPress={submit} busy={busy} disabled={!email} />
      </Card>
    </Screen>
  );
}
