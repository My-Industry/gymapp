// The member card: a dark header with three tabs, and Reminder / Renew kept at the bottom of the screen.
import { useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert as Popup, Image, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { router } from 'expo-router';
import { useFonts } from 'expo-font';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Barlow_500Medium } from '@expo-google-fonts/barlow/500Medium';
import { Barlow_600SemiBold } from '@expo-google-fonts/barlow/600SemiBold';
import { BarlowCondensed_700Bold } from '@expo-google-fonts/barlow-condensed/700Bold';
import {
  formatDate, formatPhone, memberStatus,
  todayISO, whatsappReminderLink,
} from '@lib/members.js';
import { photoUri } from '@lib/photo.js';
import { Alert, Button, Card, Hint, Loader } from '@/components/ui';
import WithMember from '@/components/WithMember';
import { BodyStatsCard, DetailsCard } from '@/components/MemberInlineCards';
import { rupees } from '@/lib/format';
import { openLink } from '@/lib/links';
import { shrinkPhoto } from '@/lib/photo';
import { useAuth } from '@/state/auth';
import { useMembers } from '@/state/members';
import { colors } from '@/theme';

/** For a plan that has expired or ends within 7 days: WhatsApp, email or SMS. */
function Reminder({ member, expired }) {
  const { gymName } = useAuth();
  const { remind, sendSms } = useMembers();
  const [sms, setSms] = useState({ status: 'idle', error: '' }); // 'idle' | 'sending' | 'sent' | 'error'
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

  const sendText = async () => {
    setSms({ status: 'sending', error: '' });
    try {
      await sendSms(member.id);
      setSms({ status: 'sent', error: '' });
    } catch (err) {
      setSms({ status: 'error', error: err.message });
    }
  };
  const confirmSms = () => Popup.alert('Send SMS?', `Send SMS to ${member.name} (${formatPhone(member.phone)})?`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Send', onPress: sendText },
  ]);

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
      <Button title="Remind by text message" icon="chatbox-outline" variant="secondary" onPress={confirmSms} busy={sms.status === 'sending'} />
      {sms.status === 'sent' && <Alert kind="success">Sent to phone</Alert>}
      <Alert>{sms.error}</Alert>
    </Card>
  );
}

const DARK = '#16191e';
const ORANGE = '#ff6b3d';
const PLAN_COLORS = { expired: '#b41f30', expiring: '#9a5b00', active: '#1b7a43', inactive: '#596070' };
const TABS = [['plan', 'Plan'], ['details', 'Details'], ['body', 'Body stats']];
const days = (n) => `${n} day${n === 1 ? '' : 's'}`;

/** What the coloured tile says: [small label, big text]. */
function planTile({ key, daysLeft }) {
  if (key === 'inactive') return ['Inactive', 'Left the gym'];
  if (key === 'expired') return ['Plan expired', `${days(-daysLeft)} ago`];
  if (key === 'expiring') return ['Plan expires', daysLeft === 0 ? 'today' : daysLeft === 1 ? 'tomorrow' : `in ${days(daysLeft)}`];
  return ['Plan active', `${days(daysLeft)} left`];
}

/** Label and value lines. A value can be text or an element. */
function Rows({ rows }) {
  return rows.filter(Boolean).map(([label, value], i) => (
    <View key={label} style={[own.row, i > 0 && own.rowLine]}>
      <Text style={own.rowLabel}>{label}</Text>
      {typeof value === 'string' ? <Text style={own.rowValue} selectable>{value}</Text> : <View style={own.rowElement}>{value}</View>}
    </View>
  ));
}

/** A panel over the screen; tapping outside it closes it. */
function Sheet({ visible, onClose, children }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={own.shade} onPress={onClose} accessibilityLabel="Close" />
      <View style={[own.sheet, { paddingBottom: 12 + insets.bottom }]}>{children}</View>
    </Modal>
  );
}

function Detail({ member: m }) {
  const { access } = useAuth();
  const readOnly = access !== 'full'; // a Trainer only looks
  const { members, removeMember, editMember, refresh, refreshing, loadPhoto, savePhoto } = useMembers();
  const insets = useSafeAreaInsets();
  const [fontsLoaded, fontError] = useFonts({ Barlow_500Medium, Barlow_600SemiBold, BarlowCondensed_700Bold });
  const [deleting, setDeleting] = useState(false);
  const [tab, setTab] = useState('plan');
  const [sheet, setSheet] = useState(''); // '' | 'menu' | 'reminder'
  const [photo, setPhoto] = useState(''); // from the sheet's "Photos" tab, read when the card opens
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');
  useEffect(() => {
    let current = true;
    loadPhoto(m.id)
      .then((d) => { if (current) setPhoto(photoUri(d.photo)); })
      .catch((err) => { if (current) setPhotoError(`Couldn't load the photo: ${err.message}`); });
    return () => { current = false; };
  }, [m.id, loadPhoto]);
  const today = todayISO();
  const status = memberStatus(m, today);
  const due = status.key === 'expiring' || status.key === 'expired';
  const [planLabel, planBig] = planTile(status);
  const mainAction = m.inactive ? 'Reactivate membership' : due ? `Renew for ${rupees(m.fee)}` : 'Upgrade plan';
  const go = (screen) => router.push({ pathname: `/member/[id]/${screen}`, params: { id: m.id } });
  const pick = (action) => () => { setSheet(''); action(); };

  /** `source` is 'camera' or 'library'. */
  const pickPhoto = async (source) => {
    const options = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 };
    let asset;
    try {
      if (source === 'camera') {
        const { granted } = await ImagePicker.requestCameraPermissionsAsync();
        if (!granted) {
          Popup.alert('Camera not allowed', "Allow the camera for Gym Manager in your phone's settings to take a photo.");
          return;
        }
      }
      const launch = source === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
      const result = await launch(options);
      if (result.canceled) return;
      [asset] = result.assets;
    } catch (err) {
      Popup.alert(source === 'camera' ? "Couldn't open the camera" : "Couldn't open your photos", err.message);
      return;
    }
    setSavingPhoto(true);
    setPhotoError('');
    try {
      const data = await shrinkPhoto(asset);
      await savePhoto(m.id, data);
      setPhoto(photoUri(data));
    } catch (err) {
      Popup.alert("Couldn't save the photo", err.message);
    } finally {
      setSavingPhoto(false);
    }
  };
  // Three buttons is the most Android shows.
  const choosePhoto = () => Popup.alert('Member photo', undefined, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Choose photo', onPress: () => pickPhoto('library') },
    { text: 'Take photo', onPress: () => pickPhoto('camera') },
  ], { cancelable: true });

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

  const saveFields = (changes) => editMember({ ...m, ...changes });

  if (deleting) return <Loader label="Deleting…" />;
  if (!fontsLoaded && !fontError) return <Loader />;

  return (
    <KeyboardAvoidingView style={own.page} behavior={Platform.OS === 'android' ? 'padding' : undefined}>
      <StatusBar style="light" />
      <View style={[own.head, { paddingTop: insets.top + 6 }]}>
        <View style={own.top}>
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button">
            <Text style={own.back}>← Back</Text>
          </Pressable>
          {!readOnly && (
            <Pressable onPress={() => setSheet('menu')} hitSlop={10} accessibilityRole="button" accessibilityLabel="More actions">
              <Text style={own.dots}>⋮</Text>
            </Pressable>
          )}
        </View>
        <View style={own.identity}>
          <Pressable
            style={own.photo} onPress={choosePhoto} disabled={readOnly || savingPhoto}
            accessibilityRole="button" accessibilityLabel={photo ? 'Change photograph' : 'Add photograph'}
          >
            {savingPhoto && <ActivityIndicator color={DARK} />}
            {!savingPhoto && (photo ? <Image source={{ uri: photo }} style={own.picture} /> : <Text style={own.photoText}>Photo</Text>)}
          </Pressable>
          <View style={own.who}>
            <Text style={own.name}>{m.name}</Text>
            <Text style={own.id}>{m.id}</Text>
          </View>
        </View>
        <View style={own.tabs}>
          {TABS.map(([key, label]) => (
            <Pressable
              key={key} style={[own.tab, tab === key && own.tabOn]} onPress={() => setTab(key)}
              accessibilityRole="tab" accessibilityState={{ selected: tab === key }}
            >
              <Text style={[own.tabText, tab === key && own.tabTextOn]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[own.body, readOnly && { paddingBottom: 16 + insets.bottom }]}
        refreshControl={<RefreshControl refreshing={Boolean(refreshing)} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />}
      >
        {Boolean(photoError) && <Alert>{photoError}</Alert>}
        {m.inactive && (
          <Alert kind="info">
            {`Inactive${m.inactiveSince ? ` since ${formatDate(m.inactiveSince)}` : ''}: this member has left the gym. To continue on the same ID (${m.id}), choose Reactivate membership.`}
          </Alert>
        )}

        {tab === 'plan' && (
          <View style={own.card}>
            <View style={[own.plan, { backgroundColor: PLAN_COLORS[status.key] }]}>
              <Text style={own.planLabel}>{planLabel}</Text>
              <Text style={own.planBig} adjustsFontSizeToFit numberOfLines={1}>{planBig}</Text>
            </View>
            <View style={own.inner}>
              <View style={own.price}>
                <Text style={[own.priceText, own.package]}>{m.gymPackage || '—'}</Text>
                <Text style={own.priceText}>{rupees(m.fee)}</Text>
              </View>
              <Rows rows={[
                ['Duration', m.plan],
                ['Started', formatDate(m.startDate)],
                [status.daysLeft < 0 ? 'Expired' : 'Expires', formatDate(m.expiryDate)],
              ]}
              />
            </View>
          </View>
        )}

        {/* Both stay mounted, so switching tabs doesn't lose what is being typed. */}
        <View style={tab !== 'details' && own.hidden}>
          <DetailsCard member={m} members={members} readOnly={readOnly} onSave={saveFields} />
        </View>
        <View style={tab !== 'body' && own.hidden}>
          <BodyStatsCard member={m} readOnly={readOnly} onSave={saveFields} />
        </View>
      </ScrollView>

      {!readOnly && (
        <View style={[own.bar, { paddingBottom: 12 + insets.bottom }]}>
          {due && (
            <Pressable style={own.outline} onPress={() => setSheet('reminder')} accessibilityRole="button">
              <Text style={own.barText}>Reminder</Text>
            </Pressable>
          )}
          <Pressable style={own.main} onPress={() => go('edit')} accessibilityRole="button">
            <Text style={own.barText}>{mainAction}</Text>
          </Pressable>
        </View>
      )}

      <Sheet visible={sheet === 'menu'} onClose={() => setSheet('')}>
        <Card>
          <Button title="Edit details" icon="create-outline" variant="secondary" onPress={pick(() => go('edit'))} />
          <Button title="History" icon="time-outline" variant="secondary" onPress={pick(() => go('history'))} />
          {!m.inactive && <Button title="Mark inactive" icon="exit-outline" variant="secondary" onPress={pick(confirmInactive)} />}
          <Button title="Delete member" icon="trash-outline" variant="danger" onPress={pick(confirmDelete)} />
        </Card>
      </Sheet>
      <Sheet visible={sheet === 'reminder'} onClose={() => setSheet('')}>
        {due && <Reminder key={`${m.id}-${m.expiryDate}`} member={m} expired={status.key === 'expired'} />}
      </Sheet>
    </KeyboardAvoidingView>
  );
}

export default function MemberDetail() {
  return <WithMember>{(member) => <Detail member={member} />}</WithMember>;
}

const medium = 'Barlow_500Medium';
const semi = 'Barlow_600SemiBold';
const condensed = 'BarlowCondensed_700Bold';
const own = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#eceef1' },
  head: { backgroundColor: DARK, paddingHorizontal: 20 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 40 },
  back: { color: '#c9ced8', fontFamily: semi, fontSize: 16 },
  dots: { color: '#fff', fontSize: 24, fontWeight: '800', paddingHorizontal: 6 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 10, marginBottom: 16 },
  photo: { width: 88, height: 88, borderRadius: 44, borderWidth: 3, borderColor: '#fff', backgroundColor: '#d9dce3', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  picture: { width: '100%', height: '100%' },
  photoText: { color: '#3d4350', fontFamily: medium, fontSize: 15 },
  who: { flex: 1 },
  name: { color: '#fff', fontFamily: condensed, fontSize: 40, lineHeight: 46 },
  id: { color: '#c9ced8', fontFamily: medium, fontSize: 15 },
  tabs: { flexDirection: 'row' },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 4, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: ORANGE },
  tabText: { color: '#c9ced8', fontFamily: semi, fontSize: 16 },
  tabTextOn: { color: '#fff' },
  body: { padding: 16, gap: 12 },
  hidden: { display: 'none' },
  card: { backgroundColor: '#fff', borderRadius: 10, overflow: 'hidden' },
  inner: { paddingHorizontal: 20, paddingBottom: 16 },
  plan: { padding: 20, gap: 2 },
  planLabel: { color: '#fff', fontFamily: medium, fontSize: 15 },
  planBig: { color: '#fff', fontFamily: condensed, fontSize: 52, lineHeight: 60 },
  price: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingTop: 18, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  priceText: { color: DARK, fontFamily: condensed, fontSize: 30 },
  package: { flexShrink: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 16, paddingVertical: 14 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.border },
  rowLabel: { color: '#596070', fontFamily: medium, fontSize: 15 },
  rowValue: { color: DARK, fontFamily: semi, fontSize: 15, flexShrink: 1, textAlign: 'right' },
  rowElement: { flexShrink: 1, alignItems: 'flex-end' },
  bar: { flexDirection: 'row', gap: 10, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#d7dae0', paddingHorizontal: 16, paddingTop: 12 },
  outline: { flex: 1, minHeight: 50, borderRadius: 8, borderWidth: 1, borderColor: '#9aa1ac', alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1.45, minHeight: 50, borderRadius: 8, backgroundColor: ORANGE, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  barText: { color: DARK, fontFamily: semi, fontSize: 16, textAlign: 'center' },
  shade: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.45)' },
  sheet: { backgroundColor: colors.bg, padding: 12, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
});
