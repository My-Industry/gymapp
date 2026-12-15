import { Text } from 'react-native';
import { styles } from '@/components/ui';
import { colors } from '@/theme';

/** A list of { icon, title, text } entries, as on the website's info pages. */
export default function MiniCards({ items }) {
  return items.map((c) => (
    <Text key={c.title} style={styles.muted}>
      <Text style={{ fontWeight: '700', color: colors.text }}>{`${c.icon}  ${c.title}`}</Text>
      {`\n${c.text}`}
    </Text>
  ));
}
