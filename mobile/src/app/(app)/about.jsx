import { useState } from 'react';
import { Text } from 'react-native';
import { ABOUT, LANGUAGES } from '@lib/aboutText.js';
import { Card, Chips, Screen, styles } from '@/components/ui';
import { colors } from '@/theme';

/** "**bold**" -> bold text */
const rich = (text) => text.split('**').map((part, i) => (
  i % 2 ? <Text key={i} style={{ fontWeight: '700', color: colors.text }}>{part}</Text> : part
));

export default function About() {
  const [lang, setLang] = useState('en');
  const t = ABOUT[lang];

  return (
    <Screen>
      <Chips value={lang} onChange={setLang} options={LANGUAGES.map((l) => ({ value: l.code, label: l.label }))} />
      <Card title={t.industryTitle}>
        <Text style={styles.muted}>{rich(t.industryBody)}</Text>
      </Card>
      <Card title={t.appTitle}>
        <Text style={styles.muted}>{t.appIntro}</Text>
        {t.appPoints.map((p) => <Text key={p} style={styles.muted}>{`•  ${p}`}</Text>)}
      </Card>
      <Card title={t.dataTitle}>
        {t.dataPoints.map((p) => <Text key={p} style={styles.muted}>•  {rich(p)}</Text>)}
      </Card>
    </Screen>
  );
}
