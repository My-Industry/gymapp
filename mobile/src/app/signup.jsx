import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { checkPassword, passwordBars } from '@lib/password.js';
import { Alert, Button, Card, Field, Hint, LinkButton, Screen } from '@/components/ui';
import * as api from '@/lib/api';
import { colors } from '@/theme';

const BAR_COLORS = { red: colors.bad, yellow: '#e0a100', green: colors.good };

export default function SignUp() {
  const [form, setForm] = useState({ username: '', email: '', password: '', confirm: '' });
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const set = (field) => (value) => { setForm((f) => ({ ...f, [field]: value })); setError(''); };
  const mismatch = form.confirm.length > 0 && form.confirm !== form.password;
  const strong = checkPassword(form.password).ok;
  const { met, color } = passwordBars(form.password);
  const ready = form.username && form.email && strong && agreed && form.confirm && !mismatch;

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      setResult(await api.signup({
        username: form.username, password: form.password, email: form.email, acceptedTerms: agreed,
      }));
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  if (result) {
    return (
      <Screen>
        {result.storage === 'sheet' || result.saved ? (
          <Card title="Account created">
            <Alert kind="success">{`Welcome, ${result.user}! You can sign in now.`}</Alert>
          </Card>
        ) : (
          <Card title="Almost done">
            <Hint>This account isn’t active yet. Send this line to the app’s owner to add to AUTH_USERS:</Hint>
            <Text selectable style={own.entry}>{result.entry}</Text>
          </Card>
        )}
        <Button title="Go to sign in" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Card>
        <Field label="Username" value={form.username} onChangeText={set('username')} autoCapitalize="none" autoCorrect={false}
          hint="3–32 characters: letters, numbers, . - _" />
        <Field label="Email address" value={form.email} onChangeText={set('email')} autoCapitalize="none" autoCorrect={false}
          keyboardType="email-address" hint="Used to reset your password if you forget it" />
        <Field label="Password" value={form.password} onChangeText={set('password')} secureTextEntry textContentType="newPassword" />
        <View style={own.bars}>
          {[1, 2, 3, 4].map((n) => (
            <View key={n} style={[own.bar, n <= met && { backgroundColor: BAR_COLORS[color] }]} />
          ))}
        </View>
        <Hint>Use 8+ characters with an uppercase letter, a lowercase letter and a special character.</Hint>
        <Field label="Confirm password" value={form.confirm} onChangeText={set('confirm')} secureTextEntry
          hint={mismatch ? "Passwords don't match" : ''} hintTone="bad" />
        <View style={own.agree}>
          <Switch value={agreed} onValueChange={setAgreed} trackColor={{ true: colors.accent }} accessibilityLabel="I agree to the Terms and Conditions" />
          <Text style={own.agreeText}>I agree to the Terms and Conditions</Text>
        </View>
        <LinkButton title="Read the Terms and Conditions" onPress={() => router.push('/terms')} />
        <Alert>{error}</Alert>
        <Button title="Create account" onPress={submit} busy={busy} disabled={!ready} />
      </Card>
    </Screen>
  );
}

const own = StyleSheet.create({
  bars: { flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.border },
  agree: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  agreeText: { flex: 1, color: colors.text },
  entry: { fontSize: 12, color: colors.text, backgroundColor: colors.neutralBg, padding: 10, borderRadius: 8 },
});
