import { useState } from 'react';
import { Alert as Popup, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  ageFromDob, bmiCategory, calculateBmi, formatDate, formatPhone, gymNameFor, memberStatus,
  todayISO, whatsappLink, whatsappReminderLink,
} from '@lib/members.js';
import { Alert, Badge, Button, Card, Facts, Hint, LinkButton, Loader, Screen } from '@/components/ui';
import WithMember from '@/components/WithMember';
import { rupees } from '@/lib/format';
import { openLink } from '@/lib/links';
import { useAuth } from '@/state/auth';
import { useMembers } from '@/state/members';
import { colors } from '@/theme';

/** For a plan that has expired or ends within 7 days: WhatsApp or email. */
function Reminder({ member, expired }) {
  const { gymName } = useAuth();
  const { remind } = useMembers();
  const [email, setEmail] = useState({ status: 'idle', error: '' }); // 'idle' | 'sending' | 'sent' | 'error'
  const link = whatsappReminderLink(member, gymName, todayISO());

  const sendEmail = async () => {
    setEmail({ status: 'sending', error: '' });
    try {
      await remind(member.id);
      setEmail({ status: 'sent', error: '' });
    } catch (err) {
      setEmail({ status: 'error', error: err.message });
    }
  };

  return (
    <Card title={`Plan ${expired ? 'expired' : 'expires'} on ${formatDate(member.expiryDate)}`}>
      {link && <Button title="Remind on WhatsApp" icon="logo-whatsapp" variant="whatsapp" onPress={() => openLink(link)} />}
      <Button
        title={email.status === 'sent' ? 'Email sent' : 'Remind by email'} icon="mail-outline" variant="secondary"
        onPress={sendEmail} busy={email.status === 'sending'}
        disabled={!member.email || email.status === 'sent'}
      />
      {!member.email && <Hint>No email saved for this member. Add one with Edit details.</Hint>}
      {email.status === 'sent' && <Alert kind="success">Email sent successfully</Alert>}
      <Alert>{email.error}</Alert>
    </Card>
  );
}

function Detail({ member: m }) {
  const { access } = useAuth();
  const readOnly = access !== 'full'; // a Trainer only looks
  const { removeMember, editMember, refresh, refreshing } = useMembers();
  const [deleting, setDeleting] = useState(false);
  const today = todayISO();
  const status = memberStatus(m, today);
  const bmi = calculateBmi(m.weightKg, m.heightCm);
  const group = bmiCategory(bmi);
  const age = ageFromDob(m.dateOfBirth, today);
  const chat = whatsappLink(m.phone);
  const go = (screen) => router.push({ pathname: `/member/[id]/${screen}`, params: { id: m.id } });

  const remove = async () => {
    setDeleting(true);
    try {
      await removeMember(m.id);
      router.back();
    } catch (err) {
      setDeleting(false);
      Popup.alert("Couldn't delete", err.message);
    }
  };
  const confirmDelete = () => Popup.alert(`Delete ${m.name}?`, `${m.id} will be removed. This can't be undone.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: remove },
  ]);

  const markInactive = async () => {
    try {
      await editMember({ ...m, inactive: true, inactiveSince: today });
    } catch (err) {
      Popup.alert("Couldn't mark inactive", err.message);
    }
  };
  const confirmInactive = () => Popup.alert(
    `${m.name} has left the gym?`,
    `They will be marked Inactive and hidden from the member list. Their ID ${m.id} is kept, and you can reactivate them any time.`,
    [{ text: 'Cancel', style: 'cancel' }, { text: 'Mark inactive', onPress: markInactive }],
  );

  if (deleting) return <Loader label="Deleting…" />;

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <View style={own.head}>
        <View style={own.headText}>
          <Text style={own.name}>{m.name}</Text>
          <Hint>{m.id}</Hint>
        </View>
        <Badge kind={status.key} label={status.label} />
      </View>

      {m.inactive && (
        <Alert kind="info">
          {`Inactive${m.inactiveSince ? ` since ${formatDate(m.inactiveSince)}` : ''}: this member has left the gym. To continue on the same ID (${m.id}), choose Reactivate membership.`}
        </Alert>
      )}
      {!readOnly && (status.key === 'expiring' || status.key === 'expired') && <Reminder key={`${m.id}-${m.expiryDate}`} member={m} expired={status.key === 'expired'} />}

      <Card>
        <Facts rows={[
          ['Phone', chat ? <LinkButton title={formatPhone(m.phone)} onPress={() => openLink(`tel:+${m.phone}`)} /> : formatPhone(m.phone)],
          ['Email', m.email ? <LinkButton title={m.email} onPress={() => openLink(`mailto:${m.email}`)} /> : '—'],
          ['Package', m.gymPackage || '—'],
          ['Duration', m.plan],
          ['Fee', rupees(m.fee)],
          ['Start date', formatDate(m.startDate)],
          ['Expiry date', formatDate(m.expiryDate)],
          ['Date of birth', m.dateOfBirth ? `${formatDate(m.dateOfBirth)}${age !== null ? ` (${age} years old)` : ''}` : '—'],
          ['Weight', m.weightKg ? `${m.weightKg} kg` : '—'],
          ['Height', m.heightCm ? `${m.heightCm} cm` : '—'],
          ['BMI', bmi !== null ? <Badge kind={group.key} label={`${bmi} · ${group.label}`} /> : '—'],
          ['WhatsApp messages', m.whatsappConsent ? 'Agreed' : 'Not agreed'],
          m.createdAt && ['Registered on', formatDate(String(m.createdAt).slice(0, 10))],
        ]}
        />
      </Card>

      {!readOnly && (
        <>
          <Button
            title={m.inactive ? 'Reactivate membership' : 'Upgrade plan / Edit details'}
            icon={m.inactive ? 'refresh-outline' : 'create-outline'} onPress={() => go('edit')}
          />
          {!m.inactive && <Button title="Update weight & height" icon="fitness-outline" variant="secondary" onPress={() => go('measurements')} />}
          <Button title="History" icon="time-outline" variant="secondary" onPress={() => go('history')} />
          {!m.inactive && <Button title="Mark inactive" icon="exit-outline" variant="secondary" onPress={confirmInactive} />}
          <Button title="Delete member" icon="trash-outline" variant="danger" onPress={confirmDelete} />
        </>
      )}
    </Screen>
  );
}

export default function MemberDetail() {
  return <WithMember>{(member) => <Detail member={member} />}</WithMember>;
}

const own = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  headText: { flexShrink: 1 },
  name: { fontSize: 22, fontWeight: '800', color: colors.text },
});
