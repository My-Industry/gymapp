// Home shows people, never money: the phone may be held up in front of members.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { dashboardStats } from '@lib/dashboard.js';
import { todayISO } from '@lib/members.js';
import LoadGate from '@/components/LoadGate';
import { Alert, Badge, Card, Empty, Hint, LinkButton, Screen, Stat } from '@/components/ui';
import { useAuth } from '@/state/auth';
import { NO_FILTERS, useMembers } from '@/state/members';
import { colors } from '@/theme';

const ATTENTION_LIMIT = 6;

function Bars({ rows }) {
  if (rows.length === 0) return <Hint>No running plans.</Hint>;
  const max = Math.max(...rows.map((r) => r.count));
  return rows.map((r) => (
    <View key={r.label} style={own.barRow}>
      <Text style={own.barLabel} numberOfLines={1}>{r.label}</Text>
      <View style={own.track}><View style={[own.fill, { width: `${(r.count / max) * 100}%` }]} /></View>
      <Text style={own.barCount}>{r.count}</Text>
    </View>
  ));
}

export default function HomeTab() {
  const { access } = useAuth();
  // Home is the app's first screen, but it is only for the owner and managers: it works from fees and dates,
  // which other staff are never sent.
  if (access === 'trainer') return <Redirect href="/members" />;
  if (access === 'housekeeping') return <Redirect href="/(app)/(tabs)/notices" />;
  return <Home />;
}

function Home() {
  const { members, warning, refresh, refreshing, setFilters } = useMembers();
  const stats = dashboardStats(members, todayISO());
  const { counts, attention, joined } = stats;
  const diff = joined.thisMonth - joined.lastMonth;

  const openMembers = (status) => {
    setFilters({ ...NO_FILTERS, status });
    router.navigate('/members');
  };

  return (
    <LoadGate>
      <Screen onRefresh={refresh} refreshing={refreshing}>
        <Alert>{warning}</Alert>
        {members.length === 0 ? (
          <Empty
            title="Welcome to Gym Manager"
            text="Register your first member and your gym’s overview will show up here."
            action="Add member"
            onAction={() => router.navigate('/add')}
          />
        ) : (
          <>
            <View style={own.tiles}>
              <Stat kind="active" value={counts.active} label="Active members" onPress={() => openMembers('active')} />
              <Stat kind="expiring" value={counts.expiring} label="Expiring in 7 days" onPress={() => openMembers('expiring')} />
              <Stat kind="expired" value={counts.expired} label="Expired this month" onPress={() => openMembers('expired')} />
              <Stat
                value={joined.thisMonth} label="New this month"
                note={diff === 0 ? 'Same as last month' : `${diff > 0 ? '+' : ''}${diff} vs last month (${joined.lastMonth})`}
              />
            </View>

            <Card title="Needs attention">
              {attention.length === 0 && <Hint>Nobody is expiring or expired right now. 🎉</Hint>}
              {attention.slice(0, ATTENTION_LIMIT).map((m) => (
                <Pressable
                  key={m.id}
                  style={({ pressed }) => [own.row, pressed && { opacity: 0.6 }]}
                  onPress={() => router.push({ pathname: '/member/[id]', params: { id: m.id } })}
                  accessibilityRole="button"
                >
                  <View style={own.rowText}>
                    <Text style={own.name}>{m.name}</Text>
                    <Hint>{m.id}</Hint>
                  </View>
                  <Badge kind={m.status.key} label={m.status.label} />
                </Pressable>
              ))}
              {attention.length > ATTENTION_LIMIT && (
                <LinkButton title={`${attention.length - ATTENTION_LIMIT} more in Members`} onPress={() => openMembers('all')} />
              )}
            </Card>

            <Card title="By package"><Bars rows={stats.byPackage} /></Card>
            <Card title="By duration"><Bars rows={stats.byPlan} /></Card>
          </>
        )}
      </Screen>
    </LoadGate>
  );
}

const own = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 4 },
  rowText: { flexShrink: 1 },
  name: { fontSize: 15, fontWeight: '600', color: colors.text },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barLabel: { width: 100, fontSize: 13, color: colors.text },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.neutralBg, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.accent, borderRadius: 5 },
  barCount: { width: 30, textAlign: 'right', fontWeight: '700', color: colors.text },
});
