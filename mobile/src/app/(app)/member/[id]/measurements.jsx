// Records a new weight and height. It saves to the member and to this month's record.
import { useState } from 'react';
import { router } from 'expo-router';
import { parseBodyDetails } from '@lib/members.js';
import BodyFields from '@/components/BodyFields';
import { Alert, Button, Card, Hint, Screen } from '@/components/ui';
import WithMember from '@/components/WithMember';
import { useMembers } from '@/state/members';

function Form({ member }) {
  const { editMember } = useMembers();
  const [weightKg, setWeight] = useState(member.weightKg == null ? '' : String(member.weightKg));
  const [heightCm, setHeight] = useState(member.heightCm == null ? '' : String(member.heightCm));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const body = parseBodyDetails({ weightKg, heightCm, dateOfBirth: member.dateOfBirth });
  const unchanged = body.weightKg === (member.weightKg ?? null) && body.heightCm === (member.heightCm ?? null);
  const typed = (setValue) => (value) => { setValue(value); setError(''); };

  const submit = async () => {
    if (body.errors.length) { setError(body.errors[0]); return; }
    if (body.weightKg === null && body.heightCm === null) { setError('Enter a weight or a height.'); return; }
    setBusy(true);
    try {
      await editMember({ ...member, weightKg: body.weightKg, heightCm: body.heightCm });
      router.back();
    } catch (err) {
      setError(err.message || "Couldn't save. Please try again.");
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Card title={member.name}>
        <Hint>
          Saved in this month’s record, so you can follow how it changes month by month on the History page.
          Updating twice in a month replaces that month’s value.
        </Hint>
        <BodyFields weightKg={weightKg} heightCm={heightCm} onWeight={typed(setWeight)} onHeight={typed(setHeight)} />
        <Alert>{error}</Alert>
        <Button title="Save" onPress={submit} busy={busy} disabled={unchanged} />
        {unchanged && <Hint>Change the weight or height to save.</Hint>}
      </Card>
    </Screen>
  );
}

export default function Measurements() {
  return <WithMember>{(member) => <Form key={member.id} member={member} />}</WithMember>;
}
