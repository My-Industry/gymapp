import { Stack } from 'expo-router';
import OwnerConsole from '@/components/OwnerConsole';
import { headerOptions } from '@/navigation';
import { useAuth } from '@/state/auth';
import { MembersProvider } from '@/state/members';

export default function AppLayout() {
  const { isOwner } = useAuth();
  // A super admin has no gym: they get the website's console instead of the gym screens.
  if (isOwner) return <OwnerConsole />;

  return (
    <MembersProvider>
      <Stack screenOptions={headerOptions}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Home' }} />
        <Stack.Screen name="member/[id]/index" options={{ title: 'Member', headerShown: false }} />
        <Stack.Screen name="member/[id]/edit" options={{ title: 'Update member' }} />
        <Stack.Screen name="member/[id]/measurements" options={{ title: 'Weight & height' }} />
        <Stack.Screen name="member/[id]/history" options={{ title: 'History' }} />
        <Stack.Screen name="record" options={{ title: 'Monthly record' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="sms" options={{ title: 'Text messages' }} />
        <Stack.Screen name="sheet-help" options={{ title: 'Connect a Google Sheet' }} />
        <Stack.Screen name="about" options={{ title: 'About us' }} />
        <Stack.Screen name="releases" options={{ title: 'Release notes' }} />
        <Stack.Screen name="attendance" options={{ title: 'Attendance' }} />
        <Stack.Screen name="campaigns" options={{ title: 'Campaigns' }} />
        <Stack.Screen name="notices" options={{ title: 'Notices' }} />
        <Stack.Screen name="staff" options={{ title: 'Staff' }} />
      </Stack>
    </MembersProvider>
  );
}
