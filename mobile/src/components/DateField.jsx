import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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

// `compact` is only the box, for use inside a row that already has its label.
export default function DateField({ label, optional, value, onChange, maximumDate, startAt, hint, compact }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(null); // iOS: the spinner's date until "Done"
  const insets = useSafeAreaInsets();

  const current = isValidISODate(value) ? toDate(value) : toDate(startAt || toISO(new Date()));
  const close = () => { setOpen(false); setDraft(null); };

  const pick = (event, date) => {
    if (Platform.OS === 'ios') { setDraft(date); return; }
    close();
    onChange(toISO(date));
  };

  return (
    <View style={ui.field}>
      {!compact && <Label optional={optional}>{label}</Label>}
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ? formatDate(value) : 'not set'}`}
        style={[ui.input, own.box, compact && own.small]}
      >
        <Text style={[own.value, compact && own.smallText, !value && { color: colors.muted }]}>{value ? formatDate(value) : 'Choose a date'}</Text>
        <Ionicons name="calendar-outline" size={20} color={colors.muted} />
      </Pressable>

      {open && Platform.OS !== 'ios' && ( // Android shows its own calendar dialog
        <DateTimePicker mode="date" value={current} maximumDate={maximumDate} onValueChange={pick} onDismiss={close} />
      )}
      {/* iOS draws the wheels where it is placed, so they get the full width of a panel of their own. */}
      {Platform.OS === 'ios' && (
        <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
          <Pressable style={own.shade} onPress={close} accessibilityLabel="Cancel" />
          <View style={[own.sheet, { paddingBottom: 12 + insets.bottom }]}>
            <Text style={own.sheetTitle} accessibilityRole="header">{label}</Text>
            <DateTimePicker
              mode="date" display="spinner" themeVariant="light" textColor={colors.text} style={own.wheels}
              value={draft || current} maximumDate={maximumDate} onValueChange={pick} onDismiss={close}
            />
            <Button title="Done" onPress={() => { onChange(toISO(draft || current)); close(); }} />
            <Button title="Cancel" variant="secondary" onPress={close} />
          </View>
        </Modal>
      )}
      {optional && value ? <LinkButton title="Clear date" onPress={() => { close(); onChange(''); }} style={own.clear} /> : null}
      {hint ? <Hint>{hint}</Hint> : null}
    </View>
  );
}

const own = StyleSheet.create({
  box: { flex: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  value: { fontSize: 16, color: colors.text },
  small: { minHeight: 40, paddingHorizontal: 10, borderRadius: 8, gap: 6 },
  smallText: { fontSize: 14 },
  clear: { alignSelf: 'flex-start' },
  shade: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.45)' },
  sheet: { backgroundColor: colors.card, paddingHorizontal: 16, paddingTop: 16, gap: 10, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: colors.text, textAlign: 'center' },
  wheels: { alignSelf: 'stretch', height: 216 },
});
