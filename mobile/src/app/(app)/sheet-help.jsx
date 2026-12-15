import { Text } from 'react-native';
import { GUIDE_INTRO, GUIDE_PROBLEMS, GUIDE_STEPS } from '@lib/sheetGuide.js';
import { Card, Hint, LinkButton, Screen, styles } from '@/components/ui';
import { openLink } from '@/lib/links';

export default function SheetHelp() {
  return (
    <Screen>
      <Text style={styles.muted}>{GUIDE_INTRO}</Text>
      <Hint>In this phone app, the Connect form is under More → Settings.</Hint>
      {GUIDE_STEPS.map((step, i) => (
        <Card key={step.title} title={`${i + 1}. ${step.title}`}>
          {step.body.map((line) => <Text key={line} style={styles.muted}>{line}</Text>)}
          {step.note && <Hint tone="bad">{step.note}</Hint>}
          {step.links?.map((l) => <LinkButton key={l.href} title={`${l.label} ↗`} onPress={() => openLink(l.href)} />)}
        </Card>
      ))}
      <Card title="If something goes wrong">
        {GUIDE_PROBLEMS.map((p) => (
          <Text key={p.problem} style={styles.muted}>
            <Text style={{ fontWeight: '700' }}>{p.problem}</Text>{`\n${p.fix}`}
          </Text>
        ))}
      </Card>
    </Screen>
  );
}
