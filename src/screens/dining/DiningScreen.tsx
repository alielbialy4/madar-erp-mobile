import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { diningAPI } from '@/api/dining';
import { AppScreen } from '@/components/layout';
import { AppBadge, AppButton } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { MadarSection, MadarSurface } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { useBranchStore } from '@/store/branchStore';
import { useAuthStore } from '@/store/authStore';
import { hasPermission } from '@/utils/permissions';
import { normalizeApiError } from '@/utils/errors';
import { tableStatusColor, tableStatusLabel, tableStatusTone } from '@/utils/diningTableStatus';
import { spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import type { DiningHall, DiningTable } from '@/types/api';

type TableRow = DiningTable & {
  dining_hall_id?: string;
  dining_hall?: { id: string; name: string };
  current_order?: { id: number; total?: number };
};

type HallGroup = {
  hallId: string;
  hallName: string;
  tables: TableRow[];
};

export function DiningScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, 'manage_dining');

  const [tables, setTables] = useState<TableRow[]>([]);
  const [halls, setHalls] = useState<DiningHall[]>([]);
  const [selectedHallId, setSelectedHallId] = useState<string>('all');
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeBranch?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [tablesRes, hallsRes] = await Promise.all([
        diningAPI.listTablesForBranch(activeBranch.id),
        canManage
          ? diningAPI.listHalls(activeBranch.id).catch(() => ({ data: [] as DiningHall[] }))
          : Promise.resolve({ data: [] as DiningHall[] }),
      ]);
      const data = tablesRes.data as { tables?: TableRow[]; status_counts?: Record<string, number> };
      setTables(Array.isArray(data?.tables) ? data.tables : []);
      setStatusCounts(data?.status_counts ?? {});
      setHalls(Array.isArray(hallsRes.data) ? hallsRes.data : []);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [activeBranch?.id, canManage]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const grouped = useMemo<HallGroup[]>(() => {
    const map = new Map<string, HallGroup>();
    for (const hall of halls) {
      map.set(hall.id, { hallId: hall.id, hallName: hall.name, tables: [] });
    }
    for (const table of tables) {
      const hallId = String(table.dining_hall_id ?? table.dining_hall?.id ?? 'unknown');
      const hallName = table.dining_hall?.name ?? halls.find((h) => h.id === hallId)?.name ?? 'غير مصنف';
      if (!map.has(hallId)) map.set(hallId, { hallId, hallName, tables: [] });
      map.get(hallId)!.tables.push(table);
    }
    return [...map.values()];
  }, [halls, tables]);

  const visibleGroups = useMemo(
    () => (selectedHallId === 'all' ? grouped : grouped.filter((g) => g.hallId === selectedHallId)),
    [grouped, selectedHallId],
  );

  const counts = useMemo(
    () => ({
      available: statusCounts.available ?? tables.filter((t) => t.status === 'available').length,
      occupied: statusCounts.occupied ?? tables.filter((t) => t.status === 'occupied').length,
      reserved: statusCounts.reserved ?? tables.filter((t) => t.status === 'reserved').length,
    }),
    [statusCounts, tables],
  );

  return (
    <AppScreen title="القاعات والطاولات" subtitle="حالة الطاولات والطلبات النشطة" refreshing={loading} onRefresh={load}>
      {!activeBranch ? <AppEmptyState title="اختر فرعاً أولاً" /> : null}
      <MadarSurface style={styles.banner}>
        <Text style={{ color: c.textMuted, fontSize: 13 }}>
          التخزين دون اتصال للقاعات غير مفعّل: لا يوجد عقد آمن لمزامنة طلبات الطاولات دون شبكة. يتطلب اتصالاً بالخادم.
        </Text>
      </MadarSurface>
      <View style={styles.actionsRow}>
        <AppButton title="وضع النادل" onPress={() => navigation.navigate('WaiterPos')} />
        {canManage ? (
          <AppButton title="قاعة جديدة" variant="secondary" onPress={() => navigation.navigate('DiningHallForm', {})} />
        ) : null}
      </View>
      <View style={styles.legendRow}>
        {(['available', 'occupied', 'reserved'] as const).map((s) => (
          <View key={s} style={[styles.legendPill, { backgroundColor: c.surface, borderColor: c.border }]}>
            <View style={[styles.dot, { backgroundColor: tableStatusColor(c, s) }]} />
            <Text style={{ fontSize: 12, fontWeight: '700', color: c.text }}>
              {tableStatusLabel(s)} ({counts[s]})
            </Text>
          </View>
        ))}
      </View>
      {grouped.length > 1 ? (
        <View style={styles.hallTabsRow}>
          <Pressable
            onPress={() => setSelectedHallId('all')}
            style={[
              styles.hallTab,
              {
                backgroundColor: selectedHallId === 'all' ? c.signatureNavy : c.surface,
                borderColor: selectedHallId === 'all' ? c.signatureNavy : c.border,
              },
            ]}
          >
            <Text style={{ fontSize: 12, fontWeight: '700', color: selectedHallId === 'all' ? c.onPrimary : c.text }}>
              الكل ({tables.length})
            </Text>
          </Pressable>
          {grouped.map((g) => {
            const active = selectedHallId === g.hallId;
            return (
              <Pressable
                key={g.hallId}
                onPress={() => setSelectedHallId(g.hallId)}
                style={[
                  styles.hallTab,
                  {
                    backgroundColor: active ? c.signatureNavy : c.surface,
                    borderColor: active ? c.signatureNavy : c.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: active ? c.onPrimary : c.text }}>
                  {g.hallName} ({g.tables.length})
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {loading ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={load} /> : null}
      {!loading && !error && activeBranch ? (
        visibleGroups.length === 0 ? (
          <AppEmptyState title="لا توجد قاعات أو طاولات" />
        ) : (
          visibleGroups.map((group) => (
            <MadarSection key={group.hallId} title={group.hallName}>
              {canManage && group.hallId !== 'unknown' ? (
                <View style={styles.hallActions}>
                  <AppButton
                    title="تعديل القاعة"
                    variant="outline"
                    size="sm"
                    onPress={() => navigation.navigate('DiningHallForm', { id: group.hallId, name: group.hallName })}
                  />
                  <AppButton
                    title="طاولة جديدة"
                    variant="secondary"
                    size="sm"
                    onPress={() => navigation.navigate('DiningTableForm', { hallId: group.hallId })}
                  />
                </View>
              ) : null}
              <View style={styles.grid}>
                {group.tables.map((table) => {
                  const isOccupied = table.status === 'occupied';
                  const isReserved = table.status === 'reserved';
                  return (
                    <Pressable
                      key={table.id}
                      onPress={() =>
                        navigation.navigate('DiningTableOrder', {
                          tableId: table.id,
                          tableName: table.name ?? String(table.number ?? table.id),
                        })
                      }
                      onLongPress={
                        canManage
                          ? () =>
                              navigation.navigate('DiningTableForm', {
                                hallId: table.dining_hall_id ?? table.dining_hall?.id ?? group.hallId,
                                tableId: table.id,
                                name: table.name,
                                number: table.number,
                                capacity: table.capacity,
                                shape: table.shape,
                                status: table.status,
                              })
                          : undefined
                      }
                      style={({ pressed }) => [
                        styles.tableTile,
                        {
                          borderColor: isOccupied ? c.primary : tableStatusColor(c, table.status),
                          backgroundColor: c.surface,
                          opacity: pressed ? 0.9 : 1,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.tableHeadStrip,
                          {
                            backgroundColor: isOccupied
                              ? c.heroNavy
                              : isReserved
                                ? c.softWarning
                                : c.surfaceMuted,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.tableName,
                            { color: isOccupied ? c.onPrimary : c.text },
                          ]}
                          numberOfLines={1}
                        >
                          {table.name || `طاولة ${table.number ?? table.id}`}
                        </Text>
                        <AppBadge label={tableStatusLabel(table.status)} tone={tableStatusTone(table.status)} />
                      </View>
                      <View style={styles.tableBody}>
                        <Text style={{ fontSize: 12, color: c.textMuted }}>{table.capacity ?? '—'} ضيوف</Text>
                        {table.current_order ? (
                          <Text style={{ fontSize: 12, color: c.primary, fontWeight: '700' }}>
                            طلب #{table.current_order.id}
                          </Text>
                        ) : null}
                        {canManage ? (
                          <Text style={{ fontSize: 10, color: c.textCaption }}>اضغط مطولاً للتعديل</Text>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </MadarSection>
          ))
        )
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  banner: { marginBottom: spacing.sm },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  hallActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  legendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  hallTabsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.md },
  hallTab: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tableTile: {
    width: '30%',
    minWidth: 132,
    flexGrow: 1,
    borderWidth: 1.5,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'stretch',
  },
  tableHeadStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
  },
  tableBody: {
    padding: spacing.sm,
    gap: 4,
    alignItems: 'flex-start',
  },
  tableName: { fontWeight: '700', fontSize: 14, flex: 1 },
});
