import { router } from 'expo-router';
import MemberForm from '@/components/MemberForm';
import { Screen } from '@/components/ui';
import WithMember from '@/components/WithMember';
import { useMembers } from '@/state/members';

export default function EditMember() {
  const { members, editMember } = useMembers();

  return (
    <WithMember>
      {(member) => (
        <Screen>
          <MemberForm
            key={member.id}
            member={member}
            others={members.filter((m) => m.id !== member.id)}
            submitLabel="Save changes"
            onSubmit={async (details) => {
              await editMember({ ...member, ...details });
              router.back();
            }}
          />
        </Screen>
      )}
    </WithMember>
  );
}
