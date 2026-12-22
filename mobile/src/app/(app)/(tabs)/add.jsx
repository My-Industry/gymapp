import { useState } from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import { formatDate, nextMemberId, reactivatedMember } from '@lib/members.js';
import LoadGate from '@/components/LoadGate';
import MemberForm from '@/components/MemberForm';
import { Screen } from '@/components/ui';
import { useMembers } from '@/state/members';

export default function AddMember() {
  const { members, addMember, editMember } = useMembers();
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

  // A student who left is back: offer their old record (same ID) instead of making a second one.
  const reactivate = async (member, details) => {
    try {
      const updated = reactivatedMember(member, details);
      await editMember(updated);
      setCount((n) => n + 1);
      Alert.alert(
        'Member reactivated',
        `${updated.name} continues as ${updated.id}. Membership runs until ${formatDate(updated.expiryDate)}.`,
        [
          { text: 'Add another', style: 'cancel' },
          { text: 'Go to members', onPress: () => router.navigate('/members') },
        ],
      );
    } catch (err) {
      Alert.alert("Couldn't reactivate", err.message);
    }
  };
  const onReturning = (member, details) => Alert.alert(
    'Reactivate existing record?',
    `${member.name} (${member.id}) is already in your records and was deactivated ${member.inactiveSince ? `on ${formatDate(member.inactiveSince)}` : '(date not recorded)'}.\n\nReactivate to continue on ${member.id} with ${details.gymPackage}, ${details.plan}, starting ${formatDate(details.startDate)}. Their history is kept.`,
    [
      { text: 'Cancel', style: 'cancel' },
      { text: `Reactivate ${member.id}`, onPress: () => reactivate(member, details) },
    ],
  );

  return (
    <LoadGate>
      <Screen key={count}>
        <MemberForm others={members} submitLabel="Register member" onSubmit={submit} onReturning={onReturning} />
      </Screen>
    </LoadGate>
  );
}
