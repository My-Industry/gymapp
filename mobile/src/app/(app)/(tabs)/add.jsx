import { useState } from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import { formatDate, nextMemberId } from '@lib/members.js';
import LoadGate from '@/components/LoadGate';
import MemberForm from '@/components/MemberForm';
import { Screen } from '@/components/ui';
import { useMembers } from '@/state/members';

export default function AddMember() {
  const { members, addMember } = useMembers();
  const [count, setCount] = useState(0); // a new key gives a blank form, scrolled to the top

  const submit = async (details) => {
    const member = { id: nextMemberId(members), ...details, createdAt: new Date().toISOString() };
    const stored = await addMember(member); // the member as saved in the sheet
    setCount((n) => n + 1);
    Alert.alert(
      'Member added',
      `${stored.name} registered as ${stored.id}. Membership runs until ${formatDate(stored.expiryDate)}.`,
      [
        { text: 'Add another', style: 'cancel' },
        { text: 'Go to members', onPress: () => router.navigate('/members') },
      ],
    );
  };

  return (
    <LoadGate>
      <Screen key={count}>
        <MemberForm others={members} submitLabel="Register member" onSubmit={submit} />
      </Screen>
    </LoadGate>
  );
}
