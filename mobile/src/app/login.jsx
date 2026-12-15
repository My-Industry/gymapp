import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Alert, Button, Card, Field, LinkButton, Screen } from '@/components/ui';
import { useAuth } from '@/state/auth';
import { colors } from '@/theme';

export default function Login() {
  const { signIn, notice } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy || !username || !password) return;
    setBusy(true);
    setError('');
    try {
      await signIn(username, password); // success swaps this screen for the app
    } catch (err) {
      setError(err.message);
      setPassword('');
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={own.page}>
      <Screen contentStyle={own.content}>
        <View style={own.brand}>
          <Text style={own.logo}>🏋️</Text>
          <Text style={own.title}>Gym Manager</Text>
          <Text style={own.sub}>Sign in to continue</Text>
        </View>
        <Card>
          <Alert>{error || notice}</Alert>
          <Field label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} textContentType="username" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry textContentType="password" onSubmitEditing={submit} returnKeyType="go" />
          <Button title="Sign in" onPress={submit} busy={busy} disabled={!username || !password} />
          <LinkButton title="Forgot password?" onPress={() => router.push('/forgot')} />
        </Card>
        <LinkButton title="New here? Create an account" onPress={() => router.push('/signup')} />
      </Screen>
    </SafeAreaView>
  );
}

const own = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  content: { flexGrow: 1, justifyContent: 'center' },
  brand: { alignItems: 'center', gap: 4 },
  logo: { fontSize: 52 },
  title: { fontSize: 26, fontWeight: '800', color: colors.text },
  sub: { color: colors.muted },
});
