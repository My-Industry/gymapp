import { router, useLocalSearchParams } from 'expo-router';
import LoadGate from '@/components/LoadGate';
import { Empty, Screen } from '@/components/ui';
import { useMembers } from '@/state/members';

/** Renders `children(member)` for the member named in the address. */
export default function WithMember({ children }) {
  const { id } = useLocalSearchParams();
  const { members } = useMembers();
  const member = members.find((m) => m.id === id);

  return (
    <LoadGate>
      {member ? children(member) : (
        <Screen><Empty title="This member is no longer registered" action="Go back" onAction={() => router.back()} /></Screen>
      )}
    </LoadGate>
  );
}
