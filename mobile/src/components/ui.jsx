// The small set of building blocks every screen uses.
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { badgeColors, colors } from '@/theme';

/** A scrolling page that stays clear of the keyboard. */
export function Screen({ children, refreshing, onRefresh, contentStyle }) {
  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'android' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, contentStyle]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        refreshControl={onRefresh
          ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={colors.accent} colors={[colors.accent]} />
          : undefined}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Card({ title, right, children, style }) {
  return (
    <View style={[styles.card, style]}>
      {(title || right) && (
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle} accessibilityRole="header">{title}</Text>
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

/** variant: 'primary' | 'secondary' | 'danger' | 'whatsapp' */
export function Button({ title, onPress, variant = 'primary', icon, disabled, busy, small }) {
  const filled = variant === 'primary' || variant === 'whatsapp';
  const color = filled ? '#fff' : variant === 'danger' ? colors.bad : colors.text;
  const off = disabled || busy;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(busy) }}
      style={({ pressed }) => [
        styles.button, styles[variant], small && styles.buttonSmall,
        off && styles.buttonOff, pressed && styles.pressed,
      ]}
    >
      {busy ? <ActivityIndicator color={color} size="small" /> : icon && <Ionicons name={icon} size={18} color={color} />}
      <Text style={[styles.buttonText, { color }, small && styles.buttonTextSmall]}>{title}</Text>
    </Pressable>
  );
}

export function LinkButton({ title, onPress, style }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="link" style={[styles.linkWrap, style]}>
      <Text style={styles.link}>{title}</Text>
    </Pressable>
  );
}

export function Label({ children, optional }) {
  return (
    <Text style={styles.label}>
      {children}
      {optional && <Text style={styles.optional}>  (optional)</Text>}
    </Text>
  );
}

/** tone: 'muted' | 'good' | 'bad' */
export function Hint({ children, tone = 'muted' }) {
  return <Text style={[styles.hint, { color: colors[tone] }]}>{children}</Text>;
}

export function Field({ label, optional, hint, hintTone, style, multiline, right, ...props }) {
  return (
    <View style={styles.field}>
      {label && <Label optional={optional}>{label}</Label>}
      <View style={styles.inputRow}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor="#9aa1ac"
          multiline={multiline}
          style={[styles.input, multiline && styles.multiline, style]}
          {...props}
        />
        {right}
      </View>
      {hint ? <Hint tone={hintTone}>{hint}</Hint> : null}
    </View>
  );
}

/** A row of choices: the phone version of a drop-down. options: [{ value, label }] or strings. */
export function Chips({ label, options, value, onChange, scroll }) {
  const chips = options.map((o) => {
    const option = typeof o === 'string' ? { value: o, label: o } : o;
    const on = option.value === value;
    return (
      <Pressable
        key={option.value}
        onPress={() => onChange(option.value)}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        style={[styles.chip, on && styles.chipOn]}
      >
        <Text style={[styles.chipText, on && styles.chipTextOn]}>{option.label}</Text>
      </Pressable>
    );
  });
  return (
    <View style={styles.field}>
      {label && <Label>{label}</Label>}
      {scroll
        ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>{chips}</ScrollView>
        : <View style={[styles.chipRow, styles.wrap]}>{chips}</View>}
    </View>
  );
}

export function Badge({ kind, label }) {
  const [backgroundColor, color] = badgeColors[String(kind).toLowerCase()] || badgeColors.existing;
  return (
    <View style={[styles.badge, { backgroundColor }]}>
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

/** A coloured message box. kind: 'error' | 'success'. Renders nothing without content. */
export function Alert({ kind = 'error', children }) {
  if (!children) return null;
  const [backgroundColor, color] = kind === 'error' ? [colors.badBg, colors.bad]
    : kind === 'info' ? [colors.neutralBg, colors.text] : [colors.goodBg, colors.good];
  return (
    <View style={[styles.alert, { backgroundColor }]} accessibilityRole="alert">
      <Text style={{ color, lineHeight: 20 }}>{children}</Text>
    </View>
  );
}

/** rows: [label, value] pairs; a value can be text or an element. */
export function Facts({ rows }) {
  return (
    <View>
      {rows.filter(Boolean).map(([label, value]) => (
        <View key={label} style={styles.fact}>
          <Text style={styles.factLabel}>{label}</Text>
          {typeof value === 'string' || typeof value === 'number'
            ? <Text style={styles.factValue} selectable>{value}</Text>
            : <View style={styles.factElement}>{value}</View>}
        </View>
      ))}
    </View>
  );
}

export function Stat({ value, label, kind, onPress, note }) {
  const [backgroundColor, color] = badgeColors[kind] || [colors.card, colors.text];
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      style={({ pressed }) => [styles.stat, { backgroundColor }, pressed && styles.pressed]}
    >
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
      {note ? <Text style={styles.statNote}>{note}</Text> : null}
    </Pressable>
  );
}

export function Loader({ label = 'Loading…' }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.accent} />
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

export function Empty({ title, text, action, onAction }) {
  return (
    <Card style={styles.empty}>
      <Text style={styles.cardTitle}>{title}</Text>
      {text ? <Text style={[styles.muted, styles.centerText]}>{text}</Text> : null}
      {action ? <Button title={action} onPress={onAction} /> : null}
    </Card>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  card: { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 16, gap: 12 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: colors.text, flexShrink: 1 },
  button: {
    flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center',
    minHeight: 46, paddingHorizontal: 18, borderRadius: 10, borderWidth: 1,
  },
  buttonSmall: { minHeight: 36, paddingHorizontal: 12 },
  primary: { backgroundColor: colors.accent, borderColor: colors.accent },
  secondary: { backgroundColor: colors.card, borderColor: colors.border },
  danger: { backgroundColor: colors.card, borderColor: colors.badBg },
  whatsapp: { backgroundColor: '#128c4b', borderColor: '#128c4b' },
  buttonOff: { opacity: 0.5 },
  pressed: { opacity: 0.7 },
  buttonText: { fontSize: 15, fontWeight: '600' },
  buttonTextSmall: { fontSize: 13 },
  linkWrap: { alignSelf: 'center', paddingVertical: 4 },
  link: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600', color: colors.text },
  optional: { fontWeight: '400', color: colors.muted },
  hint: { fontSize: 12.5, lineHeight: 18 },
  inputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    flex: 1, minHeight: 46, borderWidth: 1, borderColor: colors.border, borderRadius: 10,
    paddingHorizontal: 12, fontSize: 16, color: colors.text, backgroundColor: '#fff',
  },
  multiline: { minHeight: 130, paddingVertical: 10, textAlignVertical: 'top' },
  chipRow: { flexDirection: 'row', gap: 8 },
  wrap: { flexWrap: 'wrap' },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: '#fff' },
  chipOn: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
  chipText: { color: colors.text, fontSize: 13.5 },
  chipTextOn: { color: colors.accent, fontWeight: '700' },
  badge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' },
  badgeText: { fontSize: 12, fontWeight: '700' },
  alert: { borderRadius: 10, padding: 12 },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  factLabel: { color: colors.muted, fontSize: 14 },
  factValue: { color: colors.text, fontSize: 14, flexShrink: 1, textAlign: 'right' },
  factElement: { flexShrink: 1, alignItems: 'flex-end' },
  stat: { flexGrow: 1, flexBasis: '45%', borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14 },
  statValue: { fontSize: 26, fontWeight: '800' },
  statLabel: { color: colors.text, fontSize: 13 },
  statNote: { color: colors.muted, fontSize: 11.5, marginTop: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32, backgroundColor: colors.bg },
  centerText: { textAlign: 'center' },
  empty: { alignItems: 'center', paddingVertical: 36 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});
