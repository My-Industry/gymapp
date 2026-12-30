import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import * as Application from 'expo-application';
import { Directory, File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Updates from 'expo-updates';
import { ANDROID_VERSION_URL, isNewerBuild } from '@lib/mobileApp.js';
import { Alert, Button, Card, Hint, LinkButton, styles } from '@/components/ui';

const CHECK_EVERY_MS = 60 * 60 * 1000;
const enabled = Platform.OS === 'android' && !__DEV__; // Expo Go can't be updated this way

/**
 * Offers a newer APK (from the GitHub release) and installs it over this one. Also fetches over-the-air updates
 * when the app comes back to the front; those apply the next time it is opened.
 */
export default function UpdatePrompt() {
  const [latest, setLatest] = useState(null); // version.json, when it is newer than this app
  const [percent, setPercent] = useState(null); // while downloading
  const [error, setError] = useState('');
  const checkedAt = useRef(0);

  const check = useCallback(async () => {
    if (Date.now() - checkedAt.current < CHECK_EVERY_MS) return;
    checkedAt.current = Date.now();
    try {
      const res = await fetch(`${ANDROID_VERSION_URL}?t=${Date.now()}`);
      const info = await res.json();
      if (isNewerBuild(info, Application.nativeBuildVersion)) setLatest(info);
    } catch { /* offline: ask again later */ }
    try {
      if (Updates.isEnabled && (await Updates.checkForUpdateAsync()).isAvailable) await Updates.fetchUpdateAsync();
    } catch { /* offline: ask again later */ }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    check();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') check(); });
    return () => sub.remove();
  }, [check]);

  const install = async () => {
    setError('');
    setPercent(0);
    try {
      const dir = new Directory(Paths.cache, 'apk');
      dir.create({ idempotent: true });
      const target = new File(dir, 'gym-manager.apk');
      if (target.exists) target.delete();
      const task = File.createDownloadTask(latest.url, target, {
        onProgress: ({ bytesWritten, totalBytes }) => {
          if (totalBytes > 0) setPercent(Math.floor((bytesWritten / totalBytes) * 100));
        },
      });
      const file = await task.downloadAsync();
      // Android's own installer asks them to confirm (and, the first time, to allow installs from this app).
      await IntentLauncher.startActivityAsync('android.intent.action.INSTALL_PACKAGE', {
        data: file.contentUri,
        type: 'application/vnd.android.package-archive',
        flags: 1, // let the installer read the file
      });
    } catch {
      setError("Couldn't download the update. Check your connection and try again.");
    }
    setPercent(null);
  };

  if (!latest) return null;
  const busy = percent !== null;

  return (
    <Modal transparent animationType="fade" onRequestClose={() => setLatest(null)}>
      <View style={own.shade}>
        <Card title="Update available">
          <Text style={styles.muted}>{`Version ${latest.version} of Gym Manager is ready. Your sign-in and data stay as they are.`}</Text>
          <Alert>{error}</Alert>
          {busy && <Hint>{`Downloading… ${percent}%`}</Hint>}
          <Button title="Update" icon="download-outline" onPress={install} busy={busy} />
          {!busy && <LinkButton title="Later" onPress={() => setLatest(null)} />}
        </Card>
      </View>
    </Modal>
  );
}

const own = StyleSheet.create({
  shade: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.5)' },
});
