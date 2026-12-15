// A monthly record whose member has since been deleted.
import { useLocalSearchParams } from 'expo-router';
import { calculateBmi, formatDate, formatPhone, todayISO } from '@lib/members.js';
import { shownTag } from '@lib/monthly.js';
import { Badge, Card, Empty, Facts, Hint, Screen } from '@/components/ui';
import { rupees } from '@/lib/format';
import { useHistory } from '@/state/useHistory';

export default function Record() {
  const { id, month, phone } = useLocalSearchParams();
  const { months } = useHistory();
  const row = months.find((m) => m.month === month)?.rows.find((r) => r.id === id && r.phone === phone);

  if (!row) return <Screen><Empty title="Record not found" /></Screen>;

  const tag = shownTag(row, todayISO());
  return (
    <Screen>
      <Card title={row.name} right={<Badge kind={tag} label={tag} />}>
        <Hint>{`${row.id}. This member is no longer registered. These are the details saved for ${month}.`}</Hint>
        <Facts rows={[
          ['Phone', formatPhone(row.phone)],
          ['Package', row.gymPackage || '—'],
          ['Duration', row.plan],
          ['Fee paid', row.fee ? rupees(row.fee) : '—'],
          ['Start date', formatDate(row.startDate)],
          ['Expiry date', formatDate(row.expiryDate)],
          ['Weight', row.weightKg ? `${row.weightKg} kg` : '—'],
          ['Height', row.heightCm ? `${row.heightCm} cm` : '—'],
          ['BMI', calculateBmi(row.weightKg, row.heightCm) ?? '—'],
        ]}
        />
      </Card>
    </Screen>
  );
}
