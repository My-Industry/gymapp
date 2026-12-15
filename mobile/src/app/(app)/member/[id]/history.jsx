import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { calculateBmi, formatDate } from '@lib/members.js';
import { measurementProgress, memberHistory } from '@lib/monthly.js';
import RecordRow from '@/components/RecordRow';
import { Alert, Card, Empty, Facts, Loader, Screen, Stat } from '@/components/ui';
import { rupees } from '@/lib/format';
import { useHistory } from '@/state/useHistory';
import { useMembers } from '@/state/members';

/** "70 kg" with how much it moved since the first month it was recorded. */
function Progress({ label, unit, track }) {
  if (!track) return null;
  const suffix = unit ? ` ${unit}` : '';
  let note = 'First reading';
  if (track.change === 0) note = `No change since ${track.since}`;
  else if (track.change !== null) note = `${track.change > 0 ? '▲' : '▼'} ${Math.abs(track.change)}${suffix} since ${track.since}`;
  return <Stat value={`${track.latest}${suffix}`} label={label} note={note} />;
}

export default function History() {
  const { id } = useLocalSearchParams();
  const { members } = useMembers();
  const { status, months, error, reload } = useHistory();
  const member = members.find((m) => m.id === id);
  const history = memberHistory(months, id);
  const progress = measurementProgress(history.rows, calculateBmi);
  const joined = member?.createdAt ? String(member.createdAt).slice(0, 10) : history.firstStart;

  if ((status === 'idle' || status === 'loading') && months.length === 0) return <Loader label="Loading records…" />;

  return (
    <Screen onRefresh={reload} refreshing={status === 'loading'}>
      <Card title={member?.name || history.name || id}>
        <Facts rows={[
          ['Member ID', id],
          ['Joining date', joined ? formatDate(joined) : '—'],
          ['Records', history.count],
          ['Total fees collected', rupees(history.fees)],
        ]}
        />
      </Card>
      {status === 'error' && <Alert>{`Couldn't load the monthly records. ${error}`}</Alert>}
      {(progress.weight || progress.height) && (
        <View style={own.tiles}>
          <Progress label="Weight" unit="kg" track={progress.weight} />
          <Progress label="Height" unit="cm" track={progress.height} />
          <Progress label="BMI" unit="" track={progress.bmi} />
        </View>
      )}
      {history.rows.map((r) => <RecordRow key={`${r.month}-${r.phone}`} row={r} title={r.month} />)}
      {status === 'ready' && history.rows.length === 0 && <Empty title="No monthly records for this member yet" />}
    </Screen>
  );
}

const own = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
