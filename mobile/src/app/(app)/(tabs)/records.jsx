// One tab of the Google Sheet per month. Pick a month, or "All months" to follow a member through time.
import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { todayISO } from '@lib/members.js';
import { shownTag } from '@lib/monthly.js';
import RecordRow from '@/components/RecordRow';
import { Alert, Badge, Chips, Empty, Field, Loader } from '@/components/ui';
import { rupees } from '@/lib/format';
import { useHistory } from '@/state/useHistory';
import { useMembers } from '@/state/members';
import { colors } from '@/theme';

const TAG_ORDER = ['New', 'Renewed', 'Upgraded', 'Existing', 'Expired', 'Left'];

export default function Records() {
  const { members } = useMembers();
  const { status, months, error, code, reload } = useHistory();
  const [month, setMonth] = useState('');
  const [query, setQuery] = useState('');

  const selected = month || months[0]?.month || 'all'; // newest month until another is picked
  const all = selected === 'all';
  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, '');
  const rows = (all ? months : months.filter((m) => m.month === selected))
    .flatMap((m) => m.rows.map((r) => ({ ...r, month: m.month })))
    .filter((r) => !q
      || r.name.toLowerCase().includes(q)
      || r.id.toLowerCase().includes(q)
      || (digits.length >= 3 && r.phone.includes(digits)));

  const counts = {};
  let fees = 0;
  for (const r of rows) {
    const tag = shownTag(r, todayISO());
    counts[tag] = (counts[tag] || 0) + 1;
    fees += r.fee;
  }

  // IDs can be reused after a delete, so the name or phone has to match as well.
  const open = (row) => {
    const live = members.some((m) => m.id === row.id && (m.phone === row.phone || m.name === row.name));
    router.push(live
      ? { pathname: '/member/[id]', params: { id: row.id } }
      : { pathname: '/record', params: { id: row.id, month: row.month, phone: row.phone } });
  };

  if ((status === 'idle' || status === 'loading') && months.length === 0) {
    return <Loader label="Loading monthly records…" />;
  }

  return (
    <FlatList
      style={own.list}
      contentContainerStyle={own.content}
      data={rows}
      keyExtractor={(r) => `${r.month}-${r.id}-${r.phone}`}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={<RefreshControl refreshing={status === 'loading'} onRefresh={reload} tintColor={colors.accent} colors={[colors.accent]} />}
      ListHeaderComponent={(
        <View style={own.header}>
          {status === 'error' && (
            <Alert>
              {code === 'not-configured'
                ? 'No Google Sheet is connected yet. Connect one from More → Settings.'
                : `Couldn't load the monthly records. ${error}`}
            </Alert>
          )}
          {months.length > 0 && (
            <>
              <Chips
                scroll value={selected} onChange={setMonth}
                options={[...months.map((m) => ({ value: m.month, label: m.month })), { value: 'all', label: 'All months' }]}
              />
              <Field value={query} onChangeText={setQuery} placeholder="Search name, phone or ID" autoCorrect={false} accessibilityLabel="Search records" />
              <View style={own.summary}>
                <Badge kind="existing" label={`${rows.length} record${rows.length === 1 ? '' : 's'}`} />
                {TAG_ORDER.filter((t) => counts[t]).map((t) => <Badge key={t} kind={t} label={`${counts[t]} ${t}`} />)}
                <Badge kind="active" label={`${rupees(fees)} collected`} />
              </View>
            </>
          )}
        </View>
      )}
      ListEmptyComponent={status === 'ready' ? (
        <Empty
          title={months.length ? 'No records match' : 'No monthly records yet'}
          text={months.length ? '' : "This month's record is created the first time the app is opened. Pull down to reload."}
        />
      ) : null}
      renderItem={({ item }) => (
        <RecordRow row={item} title={all ? `${item.name} · ${item.month}` : item.name} onPress={() => open(item)} />
      )}
    />
  );
}

const own = StyleSheet.create({
  list: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 10, paddingBottom: 40 },
  header: { gap: 10 },
  summary: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
