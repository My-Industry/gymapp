import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { formatDate, isValidISODate } from '@lib/members.js';
import { Button, Hint, Label, LinkButton, styles as ui } from '@/components/ui';
import { colors } from '@/theme';

// Dates are "YYYY-MM-DD" strings everywhere, as on the website. Noon avoids any day shift.
const toDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
const toISO = (date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0'),
].join('-');

export default function DateField({ label, optional, value, onChange, maximumDate, startAt, hint }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(null); // iOS: the spinner's date until "Done"

  const current = isValidISODate(value) ? toDate(value) : toDate(startAt || toISO(new Date()));
  const close = () => { setOpen(false); setDraft(null); };

  const pick = (event, date) => {
    if (Platform.OS === 'ios') { setDraft(date); return; }
    close();
    onChange(toISO(date));
  };

  return (
    <View style={ui.field}>
      <Label optional={optional}>{label}</Label>
      <Pressable
        onPress={() => (open ? close() : setOpen(true))}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ? formatDate(value) : 'not set'}`}
        style={[ui.input, own.box]}
      >
        <Text style={[own.value, !value && { color: colors.muted }]}>{value ? formatDate(value) : 'Choose a date'}</Text>
        <Ionicons name="calendar-outline" size={20} color={colors.muted} />
      </Pressable>

      {open && (
        <View>
          <DateTimePicker
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            value={draft || current}
            maximumDate={maximumDate}
            onValueChange={pick}
            onDismiss={close}
          />
          {Platform.OS === 'ios' && (
            <Button title="Done" variant="secondary" small onPress={() => { onChange(toISO(draft || current)); close(); }} />
          )}
        </View>
      )}
      {optional && value ? <LinkButton title="Clear date" onPress={() => { close(); onChange(''); }} style={own.clear} /> : null}
      {hint ? <Hint>{hint}</Hint> : null}
    </View>
  );
}

const own = StyleSheet.create({
  box: { flex: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  value: { fontSize: 16, color: colors.text },
  clear: { alignSelf: 'flex-start' },
});
