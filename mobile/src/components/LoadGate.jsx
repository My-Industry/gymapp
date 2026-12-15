// Shown instead of a member screen while the sheet is loading or when it can't be read.
import { router } from 'expo-router';
import { Alert, Button, Empty, Loader, Screen } from '@/components/ui';
import { useAuth } from '@/state/auth';
import { useMembers } from '@/state/members';

export default function LoadGate({ children }) {
  const { isAdmin } = useAuth();
  const { load, refresh, refreshing } = useMembers();

  if (load.status === 'ready') return children;
  if (load.status === 'loading') return <Loader label="Loading members… one more rep!" />;

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      {load.code === 'not-configured' ? (
        <Empty
          title="Connect your Google Sheet"
          text={isAdmin
            ? "Your members can't load because no Google Sheet is connected yet."
            : 'No Google Sheet is connected yet. Ask an admin to connect one.'}
          action={isAdmin ? 'Connect' : undefined}
          onAction={() => router.push('/settings')}
        />
      ) : (
        <>
          <Alert>{`Couldn't load members. ${load.error}`}</Alert>
          <Button title="Try again" onPress={refresh} busy={refreshing} />
        </>
      )}
    </Screen>
  );
}
