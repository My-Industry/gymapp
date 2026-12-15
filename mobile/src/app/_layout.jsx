import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Loader } from '@/components/ui';
import { AuthProvider, useAuth } from '@/state/auth';
import { headerOptions } from '@/navigation';

function Routes() {
  const { status } = useAuth();
  if (status === 'loading') return <Loader />;

  return (
    <Stack screenOptions={headerOptions}>
      <Stack.Protected guard={status === 'out'}>
        <Stack.Screen name="login" options={{ headerShown: false, title: 'Sign in' }} />
        <Stack.Screen name="signup" options={{ title: 'Create account' }} />
        <Stack.Screen name="forgot" options={{ title: 'Forgot password' }} />
      </Stack.Protected>
      <Stack.Protected guard={status === 'in'}>
        <Stack.Screen name="(app)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Screen name="terms" options={{ title: 'Terms and Conditions' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Routes />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
