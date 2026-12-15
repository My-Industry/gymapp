import { Text } from 'react-native';
import { BENEFITS, CAMPAIGNS_INTRO, HARD_75, HOW_IT_WORKS, IDEAS } from '@lib/campaigns.js';
import MiniCards from '@/components/MiniCards';
import { Badge, Card, Hint, Screen, styles } from '@/components/ui';

export default function Campaigns() {
  return (
    <Screen>
      <Card title={CAMPAIGNS_INTRO.title} right={<Badge kind="soon" label={CAMPAIGNS_INTRO.badge} />}>
        <Text style={styles.muted}>{CAMPAIGNS_INTRO.lead}</Text>
        <Hint>{CAMPAIGNS_INTRO.note}</Hint>
      </Card>
      <Card title="How it will work"><MiniCards items={HOW_IT_WORKS} /></Card>
      <Card title={HARD_75.title}>
        <Text style={styles.muted}>{HARD_75.summary}</Text>
        <MiniCards items={HARD_75.tasks} />
      </Card>
      <Card title="More campaign ideas"><MiniCards items={IDEAS} /></Card>
      <Card title="Why run a campaign"><MiniCards items={BENEFITS} /></Card>
    </Screen>
  );
}
