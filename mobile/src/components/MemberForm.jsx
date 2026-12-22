// Add and edit share this form. The fee and duration follow the same rules as the website.
import { useState } from 'react';
import { Switch, Text, View, StyleSheet } from 'react-native';
import {
  DEFAULT_PACKAGE, PACKAGES, PACKAGE_NAMES, PLAN_NAMES, ageFromDob, calculateExpiry, findByPhone, findReturningMember,
  formatDate, formatPhone, isValidISODate, normalizeEmail, normalizePhone, planFromFee, suggestedFee,
  todayISO, validateMember,
} from '@lib/members.js';
import BodyFields from '@/components/BodyFields';
import DateField from '@/components/DateField';
import { Alert, Button, Card, Chips, Facts, Field, LinkButton } from '@/components/ui';
import { rupees } from '@/lib/format';
import { colors } from '@/theme';

const emptyForm = () => ({
  name: '',
  phone: '',
  email: '',
  gymPackage: DEFAULT_PACKAGE,
  plan: 'Monthly',
  fee: String(suggestedFee(DEFAULT_PACKAGE, 'Monthly')),
  startDate: todayISO(),
  dateOfBirth: '',
  weightKg: '',
  heightCm: '',
  whatsappConsent: false,
});

const formFor = (m) => ({
  name: m.name,
  phone: formatPhone(m.phone),
  email: m.email || '',
  gymPackage: m.gymPackage || DEFAULT_PACKAGE,
  plan: m.plan,
  fee: String(m.fee),
  startDate: m.inactive ? todayISO() : m.startDate, // coming back: the new plan starts today
  dateOfBirth: m.dateOfBirth || '',
  weightKg: m.weightKg == null ? '' : String(m.weightKg),
  heightCm: m.heightCm == null ? '' : String(m.heightCm),
  whatsappConsent: m.whatsappConsent,
});

/**
 * `member` (optional) is the one being edited. `others` are the other members, for the duplicate
 * phone check. `onSubmit` gets the cleaned details and may throw an error to show.
 * `onReturning(inactiveMember, details)` (registration only): called instead of onSubmit when the details match
 * a student who left, so the screen can offer to reactivate that record.
 */
export default function MemberForm({ member, others, submitLabel, onSubmit, onReturning }) {
  const [form, setForm] = useState(() => (member ? formFor(member) : emptyForm()));
  const [feeEdited, setFeeEdited] = useState(false); // once typed by hand, stop auto-filling
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);

  const set = (field) => (value) => {
    if (field === 'fee') setFeeEdited(true);
    setForm((f) => {
      const next = { ...f, [field]: value };
      if (field === 'fee') {
        // The amount decides the duration: ₹1,000 on a ₹500/month package = 2 months.
        next.plan = planFromFee(next.gymPackage, value, f.plan);
      } else if (field === 'gymPackage' || field === 'plan') {
        if (!feeEdited) next.fee = String(suggestedFee(next.gymPackage, next.plan) ?? f.fee);
        else if (field === 'gymPackage') next.plan = planFromFee(next.gymPackage, next.fee, next.plan);
      }
      return next;
    });
    setErrors([]);
  };

  const cleanPhone = normalizePhone(form.phone);
  const sameNumber = cleanPhone ? findByPhone(others, cleanPhone) : null;
  const duplicate = sameNumber && !(onReturning && sameNumber.inactive) ? sameNumber : null; // an inactive student is offered a Reactivate instead
  const expiry = isValidISODate(form.startDate) ? calculateExpiry(form.startDate, form.plan) : '';
  const standardFee = suggestedFee(form.gymPackage, form.plan);
  const age = ageFromDob(form.dateOfBirth);

  const submit = async () => {
    const back = onReturning ? findReturningMember(others, form) : null;
    const result = validateMember(form, back ? others.filter((m) => m.id !== back.id) : others);
    if (result.errors.length) { setErrors(result.errors); return; }
    if (back) { setErrors([]); onReturning(back, result.member); return; }
    setBusy(true);
    setErrors([]);
    try {
      await onSubmit(result.member);
    } catch (err) {
      setErrors([err.message || "Couldn't save. Please try again."]);
    } finally {
      setBusy(false);
    }
  };

  const durations = PLAN_NAMES.includes(form.plan) ? PLAN_NAMES : [...PLAN_NAMES, form.plan];
  const phoneHint = !form.phone ? ''
    : duplicate ? `Already registered to ${duplicate.name} (${duplicate.id})`
      : sameNumber ? `${sameNumber.name} (${sameNumber.id}) is inactive. You will be asked to reactivate them`
      : cleanPhone ? `Will be saved as ${formatPhone(cleanPhone)}` : 'Enter a 10-digit mobile number';

  return (
    <>
      <Card title="Member">
        <Field label="Name" value={form.name} onChangeText={set('name')} placeholder="Full name" autoCapitalize="words" />
        <Field
          label="Phone" value={form.phone} onChangeText={set('phone')} placeholder="98765 43210" keyboardType="phone-pad"
          hint={phoneHint} hintTone={duplicate || !cleanPhone ? 'bad' : 'good'}
        />
        <Field
          label="Email" optional value={form.email} onChangeText={set('email')} placeholder="name@example.com"
          keyboardType="email-address" autoCapitalize="none" autoCorrect={false}
          hint={form.email.trim() && !normalizeEmail(form.email) ? 'Enter a valid email address' : ''} hintTone="bad"
        />
      </Card>

      <Card title="Plan">
        <Chips
          label="Package" value={form.gymPackage} onChange={set('gymPackage')}
          options={PACKAGE_NAMES.map((p) => ({ value: p, label: `${p} · ${rupees(PACKAGES[p])}/mo` }))}
        />
        <Chips label="Duration" value={form.plan} onChange={set('plan')} options={durations} />
        <Field
          label="Fee (₹)" value={form.fee} onChangeText={set('fee')} keyboardType="decimal-pad" placeholder="500"
          hint={standardFee
            ? (Number(form.fee) === standardFee ? `Standard fee: ${rupees(standardFee)}` : `Standard fee is ${rupees(standardFee)}.`)
            : ''}
        />
        <DateField label="Start date" value={form.startDate} onChange={set('startDate')} />
        {member && <LinkButton title="Renewing today? Set to today" onPress={() => set('startDate')(todayISO())} />}
        <Facts rows={[['Expiry date', expiry ? formatDate(expiry) : '—']]} />
      </Card>

      <Card title="Body details">
        <DateField
          label="Date of birth" optional value={form.dateOfBirth} onChange={set('dateOfBirth')}
          maximumDate={new Date()} startAt="2000-01-01" hint={age !== null ? `Age ${age}` : ''}
        />
        <BodyFields optional weightKg={form.weightKg} heightCm={form.heightCm} onWeight={set('weightKg')} onHeight={set('heightCm')} />
      </Card>

      <Card>
        <View style={own.consent}>
          <Text style={own.consentText}>Member agrees to receive WhatsApp messages (renewal reminders, updates)</Text>
          <Switch
            value={form.whatsappConsent} onValueChange={set('whatsappConsent')}
            trackColor={{ true: colors.accent }} accessibilityLabel="WhatsApp consent"
          />
        </View>
      </Card>

      <Alert>{errors.join('\n')}</Alert>
      <Button title={submitLabel} onPress={submit} busy={busy} disabled={Boolean(duplicate)} />
    </>
  );
}

const own = StyleSheet.create({
  consent: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  consentText: { flex: 1, color: colors.text, fontSize: 14, lineHeight: 20 },
});
