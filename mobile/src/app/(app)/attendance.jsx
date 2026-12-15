import { Text } from 'react-native';
import { ATTENDANCE_INTRO, HOW_IT_WORKS, MACHINES, TIPS } from '@lib/attendance.js';
import MiniCards from '@/components/MiniCards';
import { Badge, Card, Hint, Screen, styles } from '@/components/ui';

export default function Attendance() {
  return (
    <Screen>
      <Card title={ATTENDANCE_INTRO.title} right={<Badge kind="soon" label={ATTENDANCE_INTRO.badge} />}>
        <Text style={styles.muted}>{ATTENDANCE_INTRO.lead}</Text>
        <Hint>{ATTENDANCE_INTRO.note}</Hint>
      </Card>
      <Card title="How it will work"><MiniCards items={HOW_IT_WORKS} /></Card>
      <Card title="Fingerprint machines used in gyms">
        <Hint>These are the machines we plan to connect. None is connected yet.</Hint>
        {MACHINES.map((m) => (
          <Text key={m.brand} style={styles.muted}>{`${m.brand} (${m.models}) · ${m.status}\n${m.text}`}</Text>
        ))}
      </Card>
      <Card title="Before you buy a machine"><MiniCards items={TIPS} /></Card>
    </Screen>
  );
}
