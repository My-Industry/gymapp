import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { VERSION } from '@lib/version.js';
import { Badge, Button, Card, Hint, Screen } from '@/components/ui';
import { useAuth } from '@/state/auth';
import { colors } from '@/theme';

const LINKS = [
  { href: '/settings', label: 'Settings', icon: 'settings-outline' },
  { href: '/staff', label: 'Staff', icon: 'people-circle-outline', fullOnly: true },
  { href: '/notices', label: 'Notices', icon: 'megaphone-outline', fullOnly: true },
  { href: '/attendance', label: 'Attendance', icon: 'finger-print-outline', tag: 'Beta', fullOnly: true },
  { href: '/campaigns', label: 'Campaigns', icon: 'trophy-outline', tag: 'Soon', fullOnly: true },
  { href: '/about', label: 'About us', icon: 'information-circle-outline' },
  { href: '/releases', label: 'Release notes', icon: 'sparkles-outline' },
  { href: '/terms', label: 'Terms and Conditions', icon: 'document-text-outline' },
];

export default function More() {
  const { user, title, access, signOut } = useAuth();

  const confirmSignOut = () => Alert.alert('Sign out?', `You are signed in as ${user}.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Sign out', style: 'destructive', onPress: signOut },
  ]);

  return (
    <Screen>
      <Card>
        <View style={own.profile}>
          <Ionicons name="person-circle-outline" size={44} color={colors.accent} />
          <View>
            <Text style={own.user}>{user}</Text>
            <Hint>{title}</Hint>
          </View>
        </View>
      </Card>

      <Card style={own.menu}>
        {LINKS.filter((l) => !l.fullOnly || access === 'full').map((l) => (
          <Pressable
            key={l.href}
            onPress={() => router.push(l.href)}
            style={({ pressed }) => [own.item, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
          >
            <Ionicons name={l.icon} size={22} color={colors.text} />
            <Text style={own.label}>{l.label}</Text>
            {l.tag && <Badge kind="soon" label={l.tag} />}
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        ))}
      </Card>

      <Button title="Sign out" variant="danger" icon="log-out-outline" onPress={confirmSignOut} />
      <Hint>{`Version ${VERSION}`}</Hint>
    </Screen>
  );
}

const own = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  user: { fontSize: 18, fontWeight: '700', color: colors.text },
  menu: { gap: 0, paddingVertical: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  label: { flex: 1, fontSize: 15.5, color: colors.text },
});
