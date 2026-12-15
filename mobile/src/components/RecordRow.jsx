import { Pressable, StyleSheet, Text, View } from 'react-native';
import { calculateBmi, formatDate, formatPhone, todayISO } from '@lib/members.js';
import { shownTag } from '@lib/monthly.js';
import { Badge } from '@/components/ui';
import { rupees } from '@/lib/format';
import { colors } from '@/theme';

/** One row of a month tab. `title` is the member's name or the month, depending on the screen. */
export default function RecordRow({ row, title, onPress }) {
  const tag = shownTag(row, todayISO());
  const bmi = calculateBmi(row.weightKg, row.heightCm);
  const body = [
    row.weightKg && `${row.weightKg} kg`,
    row.heightCm && `${row.heightCm} cm`,
    bmi !== null && `BMI ${bmi}`,
  ].filter(Boolean).join(' · ');

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [own.row, pressed && { opacity: 0.6 }]}
    >
      <View style={own.head}>
        <Text style={own.title}>{title}</Text>
        <Badge kind={tag} label={tag} />
      </View>
      <Text style={own.sub}>{`${row.id} · ${formatPhone(row.phone)}`}</Text>
      <Text style={own.sub}>
        {`${row.gymPackage || '—'} · ${row.plan}${row.upgradedFrom ? ` (from ${row.upgradedFrom})` : ''}`}
      </Text>
      <Text style={own.sub}>{`${formatDate(row.startDate)} → ${formatDate(row.expiryDate)}`}</Text>
      {body ? <Text style={own.sub}>{body}</Text> : null}
      <Text style={own.fee}>{`Fee paid: ${row.fee ? rupees(row.fee) : '—'}`}</Text>
    </Pressable>
  );
}

const own = StyleSheet.create({
  row: { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, gap: 3 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  title: { fontSize: 16, fontWeight: '700', color: colors.text, flexShrink: 1 },
  sub: { fontSize: 13, color: colors.muted },
  fee: { fontSize: 13.5, color: colors.text, fontWeight: '600' },
});
