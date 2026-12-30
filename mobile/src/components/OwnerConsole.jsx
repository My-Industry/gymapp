import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { Button, Hint, Loader } from '@/components/ui';
import { API_URL } from '@/lib/api';
import { useAuth } from '@/state/auth';
import { colors } from '@/theme';

// The website changes pages without loading them, so it has to tell the app where it is.
const REPORT_PATH = `
  (function () {
    var send = function () { window.ReactNativeWebView.postMessage(window.location.pathname); };
    ['pushState', 'replaceState'].forEach(function (name) {
      var original = window.history[name];
      window.history[name] = function () { original.apply(this, arguments); send(); };
    });
    window.addEventListener('popstate', send);
    send();
  })();
  true;
`;

/**
 * The super admin console: the website's own /superadmin pages. The sign-in done on the app's screen carries
 * over, because the app and this web view share their cookies.
 */
export default function OwnerConsole() {
  const { signOut } = useAuth();
  const web = useRef(null);
  const canGoBack = useRef(false);
  const leaving = useRef(false);
  const [failed, setFailed] = useState(false);

  // The website shows its own sign-in page after "Sign out" or when the session ends: use the app's instead.
  const onMessage = useCallback((event) => {
    if (leaving.current || !/^\/superadmin\/login\/?$/i.test(event.nativeEvent.data)) return;
    leaving.current = true;
    signOut();
  }, [signOut]);

  // Android's back button goes back a page inside the console first.
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!canGoBack.current) return false;
      web.current?.goBack();
      return true;
    });
    return () => back.remove();
  }, []);

  return (
    <SafeAreaView style={own.page}>
      <StatusBar style="dark" />
      {failed ? (
        <View style={own.failed}>
          <Hint>{`Can't reach ${API_URL}. Check your connection.`}</Hint>
          <Button title="Try again" onPress={() => setFailed(false)} />
          <Button title="Sign out" variant="danger" onPress={signOut} />
        </View>
      ) : (
        <WebView
          ref={web}
          source={{ uri: `${API_URL}/superadmin/home` }}
          injectedJavaScript={REPORT_PATH}
          onMessage={onMessage}
          onNavigationStateChange={(state) => { canGoBack.current = state.canGoBack; }}
          onError={() => setFailed(true)}
          sharedCookiesEnabled
          startInLoadingState
          renderLoading={() => <View style={StyleSheet.absoluteFill}><Loader /></View>}
        />
      )}
    </SafeAreaView>
  );
}

const own = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  failed: { flex: 1, justifyContent: 'center', gap: 12, padding: 24 },
});
