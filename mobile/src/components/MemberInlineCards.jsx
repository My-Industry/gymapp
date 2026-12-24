// The Details and Body stats tabs of the member card, edited in place. The phone version of
// src/components/MemberInlineCards.jsx.
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import {
  ageFromDob, bmiCategory, calculateBmi, findByPhone, formatDate, formatPhone, normalizeEmail, normalizePhone,
  parseBodyDetails, todayISO,
} from '@lib/members.js';
import DateField from '@/components/DateField';
import { Alert, Badge, Button, Hint, LinkButton } from '@/components/ui';
import { cmToFeetText, feetToCm } from '@/lib/format';
import { openLink } from '@/lib/links';
import { colors } from '@/theme';

const FIELDS = ['phone', 'email', 'dateOfBirth', 'whatsappConsent']; // "Registered on" is never edited

/** `values` is null while a card is only showing; then it holds just the fields being edited. */
function useInlineForm(onSave) {
  const [values, setValues] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return {
    values,
    error,
    busy,
    open: (start) => { setValues(start); setError(''); },
    close: () => setValues(null),
    set: (field) => (value) => { setValues((v) => ({ ...v, [field]: value })); setError(''); },
    async save(changes, problem) {
      if (problem) { setError(problem); return; }
      setBusy(true);
      try {
        await onSave(changes);
        setValues(null);
      } catch (err) {
        setError(err.message || "Couldn't save. Please try again.");
      }
      setBusy(false);
    },
  };
}

const Head = ({ title, onEdit }) => (
  <View style={own.head}>
    <Text style={own.title} accessibilityRole="header">{title}</Text>
    {onEdit && (
      <Pressable style={own.pencil} onPress={onEdit} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Edit ${title.toLowerCase()}`}>
        <Ionicons name="pencil-outline" size={18} color={colors.muted} />
      </Pressable>
    )}
  </View>
);

const Row = ({ label, first, children }) => (
  <View style={[own.row, !first && own.line]}>
    <Text style={own.label}>{label}</Text>
    <View style={own.value}>{typeof children === 'string' ? <Text style={own.text} selectable>{children}</Text> : children}</View>
  </View>
);

const Buttons = ({ form, onSave }) => (
  <View style={own.buttons}>
    <Alert>{form.error}</Alert>
    <Button title="Save" onPress={onSave} busy={form.busy} />
    <Button title="Cancel" variant="secondary" onPress={form.close} disabled={form.busy} />
  </View>
);

export function DetailsCard({ member: m, members, readOnly, onSave }) {
  const form = useInlineForm(onSave);
  const editing = form.values || {};
  const start = (f) => {
    if (f === 'phone') return formatPhone(m.phone);
    if (f === 'whatsappConsent') return Boolean(m.whatsappConsent);
    return m[f] || '';
  };
  // "+ Add" opens just its own row; the pencil opens them all.
  const edit = (...fields) => form.open({ ...editing, ...Object.fromEntries(fields.map((f) => [f, editing[f] ?? start(f)])) });
  const age = (dob) => {
    const years = dob ? ageFromDob(dob, todayISO()) : null;
    return years === null ? '' : `${years} years old`;
  };
  const add = (field) => (readOnly ? '—' : <LinkButton style={own.right} title="+ Add" onPress={() => edit(field)} />);

  const submit = () => {
    const changes = {};
    let problem = '';
    if ('phone' in editing) {
      changes.phone = normalizePhone(editing.phone);
      const taken = changes.phone && findByPhone(members.filter((x) => x.id !== m.id), changes.phone);
      if (!changes.phone) problem = 'Phone is not a valid 10-digit Indian mobile number';
      else if (taken) problem = `Phone already registered to ${taken.name} (${taken.id})`;
    }
    if ('email' in editing) {
      changes.email = normalizeEmail(editing.email);
      if (editing.email.trim() && !changes.email) problem = problem || 'Email is not a valid email address';
    }
    if ('dateOfBirth' in editing) {
      const body = parseBodyDetails({ dateOfBirth: editing.dateOfBirth });
      changes.dateOfBirth = body.dateOfBirth;
      problem = problem || body.errors[0];
    }
    if ('whatsappConsent' in editing) changes.whatsappConsent = editing.whatsappConsent;
    form.save(changes, problem);
  };

  return (
    <View style={own.card}>
      <Head title="Details" onEdit={!readOnly && !FIELDS.every((f) => f in editing) ? () => edit(...FIELDS) : null} />
      <Row label="Phone" first>
        {'phone' in editing
          ? <TextInput style={own.input} accessibilityLabel="Phone" value={editing.phone} onChangeText={form.set('phone')} keyboardType="phone-pad" />
          : <LinkButton style={own.right} title={formatPhone(m.phone)} onPress={() => openLink(`tel:+${m.phone}`)} />}
      </Row>
      <Row label="Email address">
        {'email' in editing
          ? (
            <TextInput style={own.input} accessibilityLabel="Email address" value={editing.email} onChangeText={form.set('email')}
              keyboardType="email-address" autoCapitalize="none" autoCorrect={false} placeholder="name@example.com" placeholderTextColor="#9aa1ac" />
          )
          : m.email ? <LinkButton style={own.right} title={m.email} onPress={() => openLink(`mailto:${m.email}`)} /> : add('email')}
      </Row>
      <Row label="Date of birth">
        {'dateOfBirth' in editing
          ? (
            <View style={own.dob}>
              <View style={own.date}>
                <DateField compact optional label="Date of birth" value={editing.dateOfBirth} onChange={form.set('dateOfBirth')} maximumDate={new Date()} startAt="2000-01-01" />
              </View>
              {age(editing.dateOfBirth) ? <Text style={own.age}>{age(editing.dateOfBirth).replace('years old', 'yrs')}</Text> : null}
            </View>
          )
          : m.dateOfBirth
            ? <Text style={own.text}>{formatDate(m.dateOfBirth)}  <Text style={own.age}>{age(m.dateOfBirth)}</Text></Text>
            : add('dateOfBirth')}
      </Row>
      <Row label="WhatsApp messages">
        {'whatsappConsent' in editing
          ? (
            <View style={own.dob}>
              <Text style={own.text}>{editing.whatsappConsent ? 'Agreed' : 'Not agreed'}</Text>
              <Switch accessibilityLabel="WhatsApp messages" value={editing.whatsappConsent} onValueChange={form.set('whatsappConsent')}
                trackColor={{ true: colors.accent, false: colors.border }} thumbColor="#fff" />
            </View>
          )
          : m.whatsappConsent ? 'Agreed' : 'Not agreed'}
      </Row>
      {m.createdAt ? <Row label="Registered on">{formatDate(String(m.createdAt).slice(0, 10))}</Row> : null}
      {form.values && <Buttons form={form} onSave={submit} />}
    </View>
  );
}

export function BodyStatsCard({ member: m, readOnly, onSave }) {
  const form = useInlineForm(onSave);
  const canEdit = !readOnly && !m.inactive;
  const [unit, setUnit] = useState('cm'); // how the height is being typed: 'cm' | 'ft'
  const [feetText, setFeetText] = useState('');
  const edit = () => {
    setUnit('cm');
    form.open({ weightKg: String(m.weightKg ?? ''), heightCm: String(m.heightCm ?? '') });
  };
  // Height is always stored in cm. Something unreadable is passed on as typed, so the height check reports it.
  const changeFeet = (text) => {
    setFeetText(text);
    const parsed = text.trim() ? feetToCm(text) : null;
    form.set('heightCm')(parsed ? String(parsed.cm) : text.trim());
  };
  const switchUnit = (next) => {
    if (next === unit) return;
    if (next === 'ft') setFeetText(form.values.heightCm ? cmToFeetText(form.values.heightCm) : '');
    setUnit(next);
  };
  const feet = unit === 'ft' && feetText.trim() ? feetToCm(feetText) : null;
  const shown = form.values ? parseBodyDetails(form.values) : m;
  const bmi = form.values && shown.errors.length ? null : calculateBmi(shown.weightKg, shown.heightCm);
  const group = bmiCategory(bmi);

  const submit = () => {
    const empty = shown.weightKg === null && shown.heightCm === null;
    form.save({ weightKg: shown.weightKg, heightCm: shown.heightCm }, shown.errors[0] || (empty ? 'Enter a weight or a height.' : ''));
  };

  return (
    <View style={own.card}>
      <Head title="Body stats" onEdit={canEdit && !form.values ? edit : null} />
      <View style={own.stats}>
        <View style={own.stat}>
          <Text style={own.label}>Weight</Text>
          {form.values
            ? (
              <View style={own.unit}>
                <TextInput style={[own.input, own.number]} accessibilityLabel="Weight in kg" value={form.values.weightKg} onChangeText={form.set('weightKg')} keyboardType="decimal-pad" />
                <Text style={own.label}>kg</Text>
              </View>
            )
            : <Text style={own.big}>{`${m.weightKg || '–'} kg`}</Text>}
        </View>
        <View style={own.stat}>
          <Text style={own.label}>Height</Text>
          {form.values
            ? (
              <>
                <View style={own.unit}>
                  <TextInput
                    style={[own.input, own.number]}
                    accessibilityLabel={unit === 'cm' ? 'Height in cm' : 'Height in feet and inches'}
                    value={unit === 'cm' ? form.values.heightCm : feetText}
                    onChangeText={unit === 'cm' ? form.set('heightCm') : changeFeet}
                    keyboardType="decimal-pad"
                    placeholder={unit === 'cm' ? '170' : '5.9'}
                    placeholderTextColor="#9aa1ac"
                  />
                  <Text style={own.label}>{unit}</Text>
                </View>
                <View style={own.units}>
                  {['cm', 'ft'].map((u) => (
                    <Pressable key={u} style={[own.unitChoice, unit === u && own.unitOn]} onPress={() => switchUnit(u)} hitSlop={6}
                      accessibilityRole="button" accessibilityState={{ selected: unit === u }}>
                      <Text style={[own.unitText, unit === u && own.unitTextOn]}>{u}</Text>
                    </Pressable>
                  ))}
                </View>
                {feet && <Text style={own.converted}>{`${feet.feet} ft ${feet.inches} in = ${feet.cm} cm`}</Text>}
              </>
            )
            : <Text style={own.big}>{`${m.heightCm || '–'} cm`}</Text>}
        </View>
        <View style={own.stat}>
          <Text style={own.label}>BMI</Text>
          <Text style={own.big}>{bmi ?? '–'}</Text>
          {group && <Badge kind={group.key} label={group.label} />}
        </View>
      </View>
      {form.values && <Hint>Saved in this month's record, so History shows how it changes.</Hint>}
      {form.values && <Buttons form={form} onSave={submit} />}
      {!form.values && canEdit && !m.weightKg && !m.heightCm && <Button title="Add weight & height" variant="secondary" onPress={edit} />}
    </View>
  );
}

const own = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 16, gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  title: { fontSize: 18, fontWeight: '800', color: colors.text },
  pencil: { padding: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingVertical: 5 },
  line: { borderTopWidth: 1, borderTopColor: colors.border },
  label: { color: colors.muted, fontSize: 14 },
  value: { flex: 1, alignItems: 'flex-end' },
  right: { alignSelf: 'flex-end' },
  text: { color: colors.text, fontSize: 14, fontWeight: '600', textAlign: 'right' },
  input: { alignSelf: 'stretch', minHeight: 40, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, fontSize: 15, color: colors.text },
  dob: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, alignSelf: 'stretch' },
  date: { flex: 1 },
  age: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  buttons: { gap: 8, marginTop: 10 },
  stats: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  stat: { flex: 1, backgroundColor: '#f3f4f6', borderRadius: 10, padding: 10, gap: 4, alignItems: 'flex-start' },
  big: { color: '#596070', fontSize: 22, fontWeight: '800' },
  unit: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'stretch' },
  number: { flex: 1, alignSelf: 'auto', paddingHorizontal: 6, backgroundColor: '#fff' },
  units: { flexDirection: 'row', gap: 2, padding: 2, backgroundColor: colors.border, borderRadius: 8 },
  unitChoice: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 6 },
  unitOn: { backgroundColor: '#fff' },
  unitText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  unitTextOn: { color: colors.text },
  converted: { color: colors.muted, fontSize: 11.5 },
});
