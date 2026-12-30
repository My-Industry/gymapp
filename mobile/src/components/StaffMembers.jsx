import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { compareIds } from '@lib/members.js';
import LoadGate from '@/components/LoadGate';
import { Alert, Badge, Empty, Field } from '@/components/ui';
import { useMembers } from '@/state/members';
import { colors } from '@/theme';

/** The member list for staff who are not managers: who is active (and, for a Trainer, the package). Nothing opens. */
export default function StaffMembers({ showPackage }) {
  const { members, warning, refresh, refreshing } = useMembers();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const rows = members
    .filter((m) => !q || m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q))
    .sort((a, b) => compareIds(b.id, a.id));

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
        ListHeaderComponent={(
          <View>
            <Alert>{warning}</Alert>
            <Field value={query} onChangeText={setQuery} placeholder="Search name or ID" autoCorrect={false} accessibilityLabel="Search members" />
          </View>
        )}
        ListEmptyComponent={<Empty title="Nothing to show" text={q ? 'No members match your search.' : 'No members yet.'} />}
        renderItem={({ item: m }) => (
          <View style={own.row}>
            <View style={own.rowText}>
              <Text style={own.name}>{m.name}</Text>
              <Text style={own.sub}>{showPackage ? `${m.id} · ${m.gymPackage}` : m.id}</Text>
            </View>
            <Badge kind={m.active ? 'active' : 'expired'} label={m.active ? 'Active' : 'Not active'} />
          </View>
        )}
      />
    </LoadGate>
  );
}

const own = StyleSheet.create({
  list: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 10, paddingBottom: 40 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14 },
  rowText: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  sub: { fontSize: 13, color: colors.muted },
});
