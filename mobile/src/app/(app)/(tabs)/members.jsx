import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import {
  PACKAGE_NAMES, PLAN_NAMES, compareIds, formatDate, gymNameFor, isListedMember, matchesFilters,
  memberStatus, todayISO, whatsappReminderLink,
} from '@lib/members.js';
import LoadGate from '@/components/LoadGate';
import StaffMembers from '@/components/StaffMembers';
import { Alert, Badge, Chips, Empty, Field, Hint, LinkButton } from '@/components/ui';
import { openLink } from '@/lib/links';
import { useAuth } from '@/state/auth';
import { NO_FILTERS, useMembers } from '@/state/members';
import { colors } from '@/theme';

export default function MembersTab() {
  const { access } = useAuth();
  // Staff who are not managers get the short list: the server sends them nothing more.
  return access === 'full' ? <Members /> : <StaffMembers showPackage={access === 'trainer'} />;
}

function Members() {
  const { gymName } = useAuth();
  const { members, warning, refresh, refreshing, filters, setFilters } = useMembers();
  const [query, setQuery] = useState('');
  const [moreFilters, setMoreFilters] = useState(false);
  const today = todayISO();

  // Plans that ran out in an earlier month drop off this list (they stay in Monthly records).
  const listed = useMemo(
    () => members.filter((m) => isListedMember(m, today)).map((m) => ({ ...m, status: memberStatus(m, today) })),
    [members, today],
  );
  const counts = {
    all: listed.filter((m) => m.status.key !== 'inactive').length,
    active: listed.filter((m) => m.status.key !== 'expired' && m.status.key !== 'inactive').length,
    inactive: listed.filter((m) => m.status.key === 'inactive').length,
    expiring: listed.filter((m) => m.status.key === 'expiring').length,
    expired: listed.filter((m) => m.status.key === 'expired').length,
  };

  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, '');
  const rows = listed
    .filter((m) => (!q
      || m.name.toLowerCase().includes(q)
      || m.id.toLowerCase().includes(q)
      || (m.email || '').includes(q)
      || (digits.length >= 3 && m.phone.includes(digits)))
      && matchesFilters(m, m.status.key, filters))
    .sort((a, b) => compareIds(b.id, a.id));

  const setFilter = (field) => (value) => setFilters((f) => ({ ...f, [field]: value }));
  const filtered = Object.keys(NO_FILTERS).some((k) => filters[k] !== 'all');
  const hidden = members.length - listed.length; // plans that ran out in an earlier month

  const header = (
    <View style={own.header}>
      <Alert>{warning}</Alert>
      <Field
        value={query} onChangeText={setQuery} placeholder="Search name, phone or ID" autoCorrect={false}
        accessibilityLabel="Search members"
        right={(
          <Pressable
            onPress={() => setMoreFilters((o) => !o)}
            style={[own.filterBtn, (moreFilters || filtered) && own.filterOn]}
            accessibilityRole="button"
            accessibilityLabel="Filter by package and duration"
          >
            <Ionicons name="filter-outline" size={20} color={moreFilters || filtered ? colors.accent : colors.text} />
          </Pressable>
        )}
      />
      <Chips
        scroll value={filters.status} onChange={setFilter('status')}
        options={[
          { value: 'all', label: `All (${counts.all})` },
          { value: 'active', label: `Active (${counts.active})` },
          { value: 'expiring', label: `Expiring (${counts.expiring})` },
          { value: 'expired', label: `Expired (${counts.expired})` },
          { value: 'inactive', label: `Inactive (${counts.inactive})` },
        ]}
      />
      {moreFilters && (
        <>
          <Chips
            label="Package" value={filters.gymPackage} onChange={setFilter('gymPackage')}
            options={[{ value: 'all', label: 'All' }, ...PACKAGE_NAMES.map((p) => ({ value: p, label: p }))]}
          />
          <Chips
            label="Duration" value={filters.plan} onChange={setFilter('plan')}
            options={[{ value: 'all', label: 'All' }, ...PLAN_NAMES.map((p) => ({ value: p, label: p })), { value: 'other', label: 'Other' }]}
          />
        </>
      )}
      {filtered && <LinkButton title="Clear filters" onPress={() => setFilters(NO_FILTERS)} />}
    </View>
  );

  return (
    <LoadGate>
      <FlatList
        style={own.list}
        contentContainerStyle={own.content}
        data={rows}
        keyExtractor={(m) => m.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />}
        ListHeaderComponent={header}
        ListEmptyComponent={members.length === 0 ? (
          <Empty title="No members yet" text="Register your first member to get started." action="Add member" onAction={() => router.navigate('/add')} />
        ) : (
          <Empty title="Nothing to show" text={q || filtered ? 'No members match your search or filters.' : 'No current members. Everyone’s plan has expired.'} />
        )}
        ListFooterComponent={hidden > 0 ? (
          <Hint>{`${hidden} member${hidden === 1 ? '' : 's'} whose plan expired in an earlier month ${hidden === 1 ? 'is' : 'are'} not listed here. You can still find them under Records.`}</Hint>
        ) : null}
        renderItem={({ item: m }) => {
          const reminder = m.status.key === 'expired' ? whatsappReminderLink(m, gymName, today) : null;
          return (
            <Pressable
              style={({ pressed }) => [own.row, pressed && { opacity: 0.6 }]}
              onPress={() => router.push({ pathname: '/member/[id]', params: { id: m.id } })}
              accessibilityRole="button"
              accessibilityLabel={`View details for ${m.name}`}
            >
              <View style={own.rowText}>
                <Text style={own.name}>{m.name}</Text>
                <Text style={own.sub}>{`${m.id} · ${m.gymPackage || '—'}`}</Text>
                <Text style={own.sub}>{`Expires ${formatDate(m.expiryDate)}`}</Text>
              </View>
              <View style={own.side}>
                <Badge kind={m.status.key} label={m.status.label} />
                {reminder && (
                  <Pressable
                    style={own.wa} hitSlop={8} onPress={() => openLink(reminder)}
                    accessibilityRole="button" accessibilityLabel={`Notify ${m.name} on WhatsApp`}
                  >
                    <Ionicons name="logo-whatsapp" size={20} color="#fff" />
                  </Pressable>
                )}
              </View>
            </Pressable>
          );
        }}
      />
    </LoadGate>
  );
}

const own = StyleSheet.create({
  list: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 10, paddingBottom: 40 },
  header: { gap: 10, marginBottom: 4 },
  filterBtn: { width: 46, height: 46, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  filterOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  row: { flexDirection: 'row', gap: 10, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14 },
  rowText: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  sub: { fontSize: 13, color: colors.muted },
  side: { alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  wa: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.whatsapp, alignItems: 'center', justifyContent: 'center' },
});
