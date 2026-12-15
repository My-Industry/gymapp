import { Text } from 'react-native';
import { formatDate } from '@lib/members.js';
import { TERMS, TERMS_UPDATED } from '@lib/terms.js';
import { Card, Hint, Screen, styles } from '@/components/ui';

export default function Terms() {
  return (
    <Screen>
      <Hint>{`Last updated ${formatDate(TERMS_UPDATED)}`}</Hint>
      {TERMS.map((section) => (
        <Card key={section.title} title={section.title}>
          {section.body.map((p) => <Text key={p} style={styles.muted}>{p}</Text>)}
        </Card>
      ))}
    </Screen>
  );
}
