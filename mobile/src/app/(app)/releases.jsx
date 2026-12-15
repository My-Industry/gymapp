import { Text } from 'react-native';
import { formatDate } from '@lib/members.js';
import { RELEASES, VERSION } from '@lib/version.js';
import { Badge, Card, Hint, Screen, styles } from '@/components/ui';

export default function Releases() {
  return (
    <Screen>
      {RELEASES.map((r) => (
        <Card key={r.version} title={`v${r.version}`} right={r.version === VERSION ? <Badge kind="active" label="Current" /> : null}>
          <Hint>{`${formatDate(r.date)}${r.title ? ` · ${r.title}` : ''}`}</Hint>
          {r.notes.map((n) => <Text key={n} style={styles.muted}>{`•  ${n}`}</Text>)}
        </Card>
      ))}
    </Screen>
  );
}
